use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface, transfer_checked,
    TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{Market, Pool};

/// Buy outcome tokens by depositing collateral.
/// User deposits X collateral and receives X YES + X NO tokens.
/// (1 YES + 1 NO always = 1 collateral at resolution)
#[derive(Accounts)]
pub struct BuyOutcomeTokens<'info> {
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

pub fn handler(ctx: Context<BuyOutcomeTokens>, collateral_amount: u64) -> Result<()> {
    require!(collateral_amount > 0, PmAmmError::ZeroAmount);

    // Block buying after market expiration to prevent known-outcome exploits
    let clock = Clock::get()?;
    require!(
        !ctx.accounts.market.is_expired(clock.unix_timestamp),
        PmAmmError::MarketExpired
    );

    // === H1 FIX: use post-transfer balance delta, not user-specified amount ===
    // Token-2022 mints with TransferFeeConfig deduct transfer fees; the pool receives
    // less than `collateral_amount`. Read reserve balance before/after to get real amount.
    let balance_before = ctx.accounts.collateral_reserve.amount;

    let decimals = ctx.accounts.collateral_mint.decimals;
    transfer_checked(
        CpiContext::new(
            ctx.accounts.collateral_token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.user_collateral.to_account_info(),
                mint: ctx.accounts.collateral_mint.to_account_info(),
                to: ctx.accounts.collateral_reserve.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        collateral_amount,
        decimals,
    )?;

    // Refresh collateral_reserve to read new balance
    ctx.accounts.collateral_reserve.reload()?;
    let balance_after = ctx.accounts.collateral_reserve.amount;
    let actual_received = balance_after.checked_sub(balance_before)
        .ok_or(PmAmmError::MathOverflow)?;
    require!(actual_received > 0, PmAmmError::SwapAmountTooSmall);

    // Compute fee and mint amount from ACTUAL received (not user-specified) to stay solvent
    let fee = (actual_received as u128)
        .checked_mul(ctx.accounts.pool.fee_bps as u128)
        .ok_or(PmAmmError::MathOverflow)?
        .checked_div(10_000)
        .ok_or(PmAmmError::MathOverflow)? as u64;
    let mint_amount = actual_received.checked_sub(fee).ok_or(PmAmmError::MathOverflow)?;
    require!(mint_amount > 0, PmAmmError::SwapAmountTooSmall);

    // Mint YES and NO tokens 1:1 with (actual_received - fee)
    let market = &ctx.accounts.market;
    let market_id_bytes = market.market_id.to_le_bytes();
    let market_bump = market.bump;
    let market_seeds: &[&[u8]] = &[MARKET_SEED, market_id_bytes.as_ref(), &[market_bump]];

    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.yes_mint.to_account_info(),
                to: ctx.accounts.user_yes.to_account_info(),
                authority: ctx.accounts.market.to_account_info(),
            },
            &[market_seeds],
        ),
        mint_amount,
    )?;

    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.no_mint.to_account_info(),
                to: ctx.accounts.user_no.to_account_info(),
                authority: ctx.accounts.market.to_account_info(),
            },
            &[market_seeds],
        ),
        mint_amount,
    )?;

    // Update pool collateral tracking with ACTUAL received amount
    let pool = &mut ctx.accounts.pool;
    pool.total_collateral = pool
        .total_collateral
        .checked_add(actual_received)
        .ok_or(PmAmmError::MathOverflow)?;

    msg!("Bought {} YES+NO, fee {} USDG retained for LPs", mint_amount, fee);

    Ok(())
}
