use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, Token, TokenAccount};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
    transfer_checked, TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{Market, Pool};

/// Sell outcome tokens: burn X YES + X NO → receive X USDG (minus fee).
/// Inverse of buy_outcome_tokens. Works before resolution.
/// Uses the pool's fee_bps (same as buy) — fees stay in collateral_reserve for LPs.
#[derive(Accounts)]
pub struct SellOutcomeTokens<'info> {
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

    #[account(
        mut,
        constraint = collateral_reserve.key() == pool.collateral_reserve,
    )]
    pub collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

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

    #[account(
        mut,
        constraint = user_collateral.mint == market.collateral_mint,
        constraint = user_collateral.owner == user.key(),
    )]
    pub user_collateral: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        mut,
        constraint = user_yes.mint == market.yes_mint,
        constraint = user_yes.owner == user.key(),
    )]
    pub user_yes: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = user_no.mint == market.no_mint,
        constraint = user_no.owner == user.key(),
    )]
    pub user_no: Box<Account<'info, TokenAccount>>,

    #[account(
        constraint = collateral_mint.key() == market.collateral_mint,
    )]
    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    pub token_program: Program<'info, Token>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<SellOutcomeTokens>, amount: u64) -> Result<()> {
    require!(amount > 0, PmAmmError::ZeroAmount);

    // Must hold >= amount of each side
    require!(ctx.accounts.user_yes.amount >= amount, PmAmmError::InsufficientLiquidity);
    require!(ctx.accounts.user_no.amount >= amount, PmAmmError::InsufficientLiquidity);

    // Burn amount YES and amount NO from user
    token::burn(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.yes_mint.to_account_info(),
                from: ctx.accounts.user_yes.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        amount,
    )?;

    token::burn(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.no_mint.to_account_info(),
                from: ctx.accounts.user_no.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        amount,
    )?;

    // Compute fee (same as buy: pool.fee_bps, paid in USDG)
    let fee = (amount as u128)
        .checked_mul(ctx.accounts.pool.fee_bps as u128)
        .ok_or(PmAmmError::MathOverflow)?
        .checked_div(10_000)
        .ok_or(PmAmmError::MathOverflow)? as u64;
    let payout = amount.checked_sub(fee).ok_or(PmAmmError::MathOverflow)?;

    // Cap payout at available collateral (should always be >= amount if solvent)
    let available = ctx.accounts.collateral_reserve.amount;
    require!(available >= payout, PmAmmError::InsufficientCollateral);

    // Transfer USDG from pool → user (with Token-2022 interface)
    let market_key = ctx.accounts.market.key();
    let pool_bump = ctx.accounts.pool.bump;
    let pool_seeds: &[&[u8]] = &[POOL_SEED, market_key.as_ref(), &[pool_bump]];
    let decimals = ctx.accounts.collateral_mint.decimals;

    transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.collateral_token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.collateral_reserve.to_account_info(),
                mint: ctx.accounts.collateral_mint.to_account_info(),
                to: ctx.accounts.user_collateral.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            },
            &[pool_seeds],
        ),
        payout,
        decimals,
    )?;

    // Update pool tracking — fees stay in reserve for LPs
    let pool = &mut ctx.accounts.pool;
    pool.total_collateral = pool.total_collateral.saturating_sub(payout);

    msg!("Sold {} YES+NO pairs → {} USDG (fee {} retained)", amount, payout, fee);
    Ok(())
}
