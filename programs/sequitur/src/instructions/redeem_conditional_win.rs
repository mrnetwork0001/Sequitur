use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
};
use pm_amm::program::PmAmm;
use pm_amm::state::{Market, Pool};

use crate::cpi_helpers::{redeem_market, select_branch, RedeemArgs};
use crate::errors::SequiturError;
use crate::state::{ConditionalPair, ConditionalWinRedeemed};

/// Single-tx 1-click redemption when both Market B|condition and Market A have resolved:
/// 1. Redeem (B|cond) shares -> cond collateral (A_YES or A_NO).
/// 2. Redeem A_YES / A_NO -> USDC directly to user's wallet.
#[derive(Accounts)]
pub struct RedeemConditionalWin<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    pub pair: Box<Account<'info, ConditionalPair>>,

    #[account(constraint = market_a.key() == pair.market_a)]
    pub market_a: Box<Account<'info, Market>>,

    #[account(mut, constraint = pool_a.market == market_a.key())]
    pub pool_a: Box<Account<'info, Pool>>,

    #[account(mut, constraint = a_collateral_reserve.key() == pool_a.collateral_reserve)]
    pub a_collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(constraint = a_yes_reserve.key() == pool_a.yes_reserve)]
    pub a_yes_reserve: Box<Account<'info, TokenAccount>>,

    #[account(constraint = a_no_reserve.key() == pool_a.no_reserve)]
    pub a_no_reserve: Box<Account<'info, TokenAccount>>,

    #[account(mut, constraint = a_yes_mint.key() == market_a.yes_mint)]
    pub a_yes_mint: Box<Account<'info, Mint>>,

    #[account(mut, constraint = a_no_mint.key() == market_a.no_mint)]
    pub a_no_mint: Box<Account<'info, Mint>>,

    #[account(
        mut,
        constraint = user_usdc.mint == market_a.collateral_mint,
        constraint = user_usdc.owner == user.key(),
    )]
    pub user_usdc: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        mut,
        constraint = user_a_yes.mint == market_a.yes_mint,
        constraint = user_a_yes.owner == user.key(),
    )]
    pub user_a_yes: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = user_a_no.mint == market_a.no_mint,
        constraint = user_a_no.owner == user.key(),
    )]
    pub user_a_no: Box<Account<'info, TokenAccount>>,

    #[account(constraint = collateral_mint.key() == market_a.collateral_mint)]
    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    pub market_b: Box<Account<'info, Market>>,

    #[account(mut, constraint = pool_b.market == market_b.key())]
    pub pool_b: Box<Account<'info, Pool>>,

    #[account(mut, constraint = b_collateral_reserve.key() == pool_b.collateral_reserve)]
    pub b_collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(constraint = b_yes_reserve.key() == pool_b.yes_reserve)]
    pub b_yes_reserve: Box<Account<'info, TokenAccount>>,

    #[account(constraint = b_no_reserve.key() == pool_b.no_reserve)]
    pub b_no_reserve: Box<Account<'info, TokenAccount>>,

    #[account(mut, constraint = b_yes_mint.key() == market_b.yes_mint)]
    pub b_yes_mint: Box<Account<'info, Mint>>,

    #[account(mut, constraint = b_no_mint.key() == market_b.no_mint)]
    pub b_no_mint: Box<Account<'info, Mint>>,

    #[account(
        mut,
        constraint = user_b_yes.mint == market_b.yes_mint,
        constraint = user_b_yes.owner == user.key(),
    )]
    pub user_b_yes: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        constraint = user_b_no.mint == market_b.no_mint,
        constraint = user_b_no.owner == user.key(),
    )]
    pub user_b_no: Box<Account<'info, TokenAccount>>,

    pub pm_amm_program: Program<'info, PmAmm>,
    pub token_program: Program<'info, Token>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<RedeemConditionalWin>, condition_yes: bool) -> Result<()> {
    let expected_market_b = if condition_yes {
        ctx.accounts.pair.market_b_given_a
    } else {
        ctx.accounts.pair.market_b_given_not_a
    };
    require!(
        ctx.accounts.market_b.key() == expected_market_b,
        SequiturError::BranchMarketMismatch
    );

    let usdc_before = ctx.accounts.user_usdc.amount;

    let (active_cond_mint, user_active_cond, _) = select_branch(
        condition_yes,
        &ctx.accounts.a_yes_mint,
        &ctx.accounts.a_no_mint,
        &mut ctx.accounts.user_a_yes,
        &mut ctx.accounts.user_a_no,
    );
    let active_cond_info = user_active_cond.to_account_info();

    // Step 1: Redeem conditional outcome tokens -> active conditional collateral (A_YES / A_NO)
    redeem_market(RedeemArgs {
        pm_amm_program: ctx.accounts.pm_amm_program.to_account_info(),
        user: ctx.accounts.user.to_account_info(),
        market: ctx.accounts.market_b.to_account_info(),
        pool: ctx.accounts.pool_b.to_account_info(),
        collateral_reserve: ctx.accounts.b_collateral_reserve.to_account_info(),
        yes_reserve: ctx.accounts.b_yes_reserve.to_account_info(),
        no_reserve: ctx.accounts.b_no_reserve.to_account_info(),
        yes_mint: ctx.accounts.b_yes_mint.to_account_info(),
        no_mint: ctx.accounts.b_no_mint.to_account_info(),
        user_yes: ctx.accounts.user_b_yes.to_account_info(),
        user_no: ctx.accounts.user_b_no.to_account_info(),
        user_collateral: active_cond_info,
        collateral_mint: active_cond_mint,
        token_program: ctx.accounts.token_program.to_account_info(),
        collateral_token_program: ctx.accounts.token_program.to_account_info(),
    })?;

    // Step 2: Redeem A_YES / A_NO -> USDC directly to user wallet
    redeem_market(RedeemArgs {
        pm_amm_program: ctx.accounts.pm_amm_program.to_account_info(),
        user: ctx.accounts.user.to_account_info(),
        market: ctx.accounts.market_a.to_account_info(),
        pool: ctx.accounts.pool_a.to_account_info(),
        collateral_reserve: ctx.accounts.a_collateral_reserve.to_account_info(),
        yes_reserve: ctx.accounts.a_yes_reserve.to_account_info(),
        no_reserve: ctx.accounts.a_no_reserve.to_account_info(),
        yes_mint: ctx.accounts.a_yes_mint.to_account_info(),
        no_mint: ctx.accounts.a_no_mint.to_account_info(),
        user_yes: ctx.accounts.user_a_yes.to_account_info(),
        user_no: ctx.accounts.user_a_no.to_account_info(),
        user_collateral: ctx.accounts.user_usdc.to_account_info(),
        collateral_mint: ctx.accounts.collateral_mint.to_account_info(),
        token_program: ctx.accounts.token_program.to_account_info(),
        collateral_token_program: ctx.accounts.collateral_token_program.to_account_info(),
    })?;

    ctx.accounts.user_usdc.reload()?;
    let usdc_payout = ctx.accounts.user_usdc.amount.saturating_sub(usdc_before);

    emit!(ConditionalWinRedeemed {
        pair_id: ctx.accounts.pair.pair_id,
        trader: ctx.accounts.user.key(),
        condition_yes,
        usdc_payout,
    });

    Ok(())
}
