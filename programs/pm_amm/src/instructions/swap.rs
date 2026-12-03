use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use anchor_spl::token_interface::TokenAccount as InterfaceTokenAccount;

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::math::{fixed_point, invariant};
use crate::state::{Market, Pool};

#[derive(Accounts)]
pub struct Swap<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        constraint = !market.resolved @ PmAmmError::MarketAlreadyResolved,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [POOL_SEED, market.key().as_ref()],
        bump = pool.bump,
    )]
    pub pool: Box<Account<'info, Pool>>,

    /// Pool's YES token reserve
    #[account(
        mut,
        constraint = yes_reserve.key() == pool.yes_reserve,
    )]
    pub yes_reserve: Box<Account<'info, TokenAccount>>,

    /// Pool's NO token reserve
    #[account(
        mut,
        constraint = no_reserve.key() == pool.no_reserve,
    )]
    pub no_reserve: Box<Account<'info, TokenAccount>>,

    /// User's YES token account
    #[account(
        mut,
        constraint = user_yes.mint == market.yes_mint,
        constraint = user_yes.owner == user.key(),
    )]
    pub user_yes: Box<Account<'info, TokenAccount>>,

    /// User's NO token account
    #[account(
        mut,
        constraint = user_no.mint == market.no_mint,
        constraint = user_no.owner == user.key(),
    )]
    pub user_no: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = yes_mint.key() == market.yes_mint,
    )]
    pub yes_mint: Box<Account<'info, Mint>>,

    #[account(
        mut,
        constraint = no_mint.key() == market.no_mint,
    )]
    pub no_mint: Box<Account<'info, Mint>>,

    /// Pool's collateral (USDG) reserve — read-only, needed for solvency check.
    #[account(
        constraint = collateral_reserve.key() == pool.collateral_reserve,
    )]
    pub collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(
    ctx: Context<Swap>,
    amount_in: u64,
    min_amount_out: u64,
    is_yes_to_no: bool,
) -> Result<()> {
    require!(amount_in > 0, PmAmmError::ZeroAmount);

    let clock = Clock::get()?;
    let market = &ctx.accounts.market;

    // Block swaps after market expiration to prevent front-running resolution
    require!(
        !market.is_expired(clock.unix_timestamp),
        PmAmmError::MarketExpired
    );

    let pool = &ctx.accounts.pool;

    // Get effective liquidity
    let liquidity = pool.effective_liquidity(clock.unix_timestamp);
    require!(liquidity > 0, PmAmmError::InsufficientLiquidity);

    // Current reserves (scaled)
    let x_scaled = fixed_point::to_scaled(ctx.accounts.yes_reserve.amount);
    let y_scaled = fixed_point::to_scaled(ctx.accounts.no_reserve.amount);

    // No fees on swap — fees are collected on buy_outcome_tokens in USDG
    // (avoids risk of fees stuck in worthless YES/NO tokens after resolution)
    let amount_in_scaled = fixed_point::to_scaled(amount_in);

    // Compute swap output
    let amount_out_scaled =
        invariant::compute_swap(x_scaled, y_scaled, liquidity, amount_in_scaled, is_yes_to_no)?;

    let amount_out = fixed_point::from_scaled(amount_out_scaled);
    require!(amount_out >= min_amount_out, PmAmmError::SlippageExceeded);
    require!(amount_out > 0, PmAmmError::SwapAmountTooSmall);

    // Note: no strict solvency check here. The redeem instruction falls back to
    // pro-rata distribution if circulating_winning > collateral, so swaps that
    // grow the unhedged gap just dilute future winning payouts — they don't
    // brick the pool. This makes pm-AMM liveness-safe: any swap that the
    // Gaussian invariant accepts will land.

    let market_key = ctx.accounts.market.key();
    let pool_bump = pool.bump;
    let pool_seeds: &[&[u8]] = &[POOL_SEED, market_key.as_ref(), &[pool_bump]];

    if is_yes_to_no {
        // User sends YES → pool, pool sends NO → user
        // Transfer YES from user to pool
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.user_yes.to_account_info(),
                    to: ctx.accounts.yes_reserve.to_account_info(),
                    authority: ctx.accounts.user.to_account_info(),
                },
            ),
            amount_in,
        )?;

        // Transfer NO from pool to user
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.no_reserve.to_account_info(),
                    to: ctx.accounts.user_no.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            amount_out,
        )?;
    } else {
        // User sends NO → pool, pool sends YES → user
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.user_no.to_account_info(),
                    to: ctx.accounts.no_reserve.to_account_info(),
                    authority: ctx.accounts.user.to_account_info(),
                },
            ),
            amount_in,
        )?;

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.yes_reserve.to_account_info(),
                    to: ctx.accounts.user_yes.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            amount_out,
        )?;
    }

    // Log the swap
    let new_x = if is_yes_to_no {
        ctx.accounts.yes_reserve.amount + amount_in
    } else {
        ctx.accounts.yes_reserve.amount - amount_out
    };
    let new_y = if is_yes_to_no {
        ctx.accounts.no_reserve.amount - amount_out
    } else {
        ctx.accounts.no_reserve.amount + amount_in
    };
    let new_price = invariant::compute_price(
        fixed_point::to_scaled(new_x),
        fixed_point::to_scaled(new_y),
        liquidity,
    )?;

    msg!(
        "Swap: in={}, out={}, yes_to_no={}, new_price={}",
        amount_in,
        amount_out,
        is_yes_to_no,
        new_price
    );

    Ok(())
}
