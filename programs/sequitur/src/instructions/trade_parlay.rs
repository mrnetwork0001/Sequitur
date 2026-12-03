use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
};
use pm_amm::program::PmAmm;
use pm_amm::state::{Market, Pool};

use crate::cpi_helpers::{buy_and_track, select_branch, swap_and_track, BuyOutcomeArgs, SwapArgs};
use crate::errors::SequiturError;
use crate::state::{ConditionalPair, ConditionalTradeExecuted};

/// Execute a correlated parlay (A AND B) priced at P(A) * P(B | A) in one atomic transaction:
/// 1. Mint A_YES + A_NO on Market A, then swap the opposite leg into the chosen A leg.
/// 2. Deploy total A leg tokens into Market B | condition and swap into target B side.
#[derive(Accounts)]
pub struct TradeParlay<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(mut)]
    pub pair: Box<Account<'info, ConditionalPair>>,

    #[account(
        constraint = market_a.key() == pair.market_a,
        constraint = !market_a.resolved @ SequiturError::ConditionAlreadyResolved,
    )]
    pub market_a: Box<Account<'info, Market>>,

    #[account(mut, constraint = pool_a.market == market_a.key())]
    pub pool_a: Box<Account<'info, Pool>>,

    #[account(mut, constraint = a_collateral_reserve.key() == pool_a.collateral_reserve)]
    pub a_collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(mut, constraint = a_yes_reserve.key() == pool_a.yes_reserve)]
    pub a_yes_reserve: Box<Account<'info, TokenAccount>>,

    #[account(mut, constraint = a_no_reserve.key() == pool_a.no_reserve)]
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

    #[account(mut, constraint = b_yes_reserve.key() == pool_b.yes_reserve)]
    pub b_yes_reserve: Box<Account<'info, TokenAccount>>,

    #[account(mut, constraint = b_no_reserve.key() == pool_b.no_reserve)]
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

pub fn handler(
    ctx: Context<TradeParlay>,
    amount_usdc: u64,
    condition_yes: bool,
    target_b_yes: bool,
    min_a_out: u64,
    min_b_out: u64,
) -> Result<()> {
    require!(amount_usdc > 0, SequiturError::ZeroAmount);

    let expected_market_b = if condition_yes {
        ctx.accounts.pair.market_b_given_a
    } else {
        ctx.accounts.pair.market_b_given_not_a
    };
    require!(
        ctx.accounts.market_b.key() == expected_market_b,
        SequiturError::BranchMarketMismatch
    );

    let a_yes_info = ctx.accounts.user_a_yes.to_account_info();
    let a_no_info = ctx.accounts.user_a_no.to_account_info();
    let b_yes_info = ctx.accounts.user_b_yes.to_account_info();
    let b_no_info = ctx.accounts.user_b_no.to_account_info();

    let (active_cond_mint, user_active_cond, user_unwanted_a) = select_branch(
        condition_yes,
        &ctx.accounts.a_yes_mint,
        &ctx.accounts.a_no_mint,
        &mut ctx.accounts.user_a_yes,
        &mut ctx.accounts.user_a_no,
    );
    let active_before = user_active_cond.amount;
    let active_cond_info = user_active_cond.to_account_info();

    // Step 1: Mint A_YES + A_NO on Market A, tracking unwanted A side to swap.
    let swap_a_in = buy_and_track(
        BuyOutcomeArgs {
            pm_amm_program: ctx.accounts.pm_amm_program.to_account_info(),
            user: ctx.accounts.user.to_account_info(),
            market: ctx.accounts.market_a.to_account_info(),
            pool: ctx.accounts.pool_a.to_account_info(),
            collateral_reserve: ctx.accounts.a_collateral_reserve.to_account_info(),
            yes_mint: ctx.accounts.a_yes_mint.to_account_info(),
            no_mint: ctx.accounts.a_no_mint.to_account_info(),
            user_collateral: ctx.accounts.user_usdc.to_account_info(),
            user_yes: a_yes_info.clone(),
            user_no: a_no_info.clone(),
            collateral_mint: ctx.accounts.collateral_mint.to_account_info(),
            token_program: ctx.accounts.token_program.to_account_info(),
            collateral_token_program: ctx.accounts.collateral_token_program.to_account_info(),
        },
        amount_usdc,
        user_unwanted_a,
    )?;
    require!(swap_a_in > 0, SequiturError::ZeroOutput);

    // Step 2: Swap unwanted A leg into chosen A leg on Market A (amplifying parlay stake).
    swap_and_track(
        SwapArgs {
            pm_amm_program: ctx.accounts.pm_amm_program.to_account_info(),
            user: ctx.accounts.user.to_account_info(),
            market: ctx.accounts.market_a.to_account_info(),
            pool: ctx.accounts.pool_a.to_account_info(),
            yes_reserve: ctx.accounts.a_yes_reserve.to_account_info(),
            no_reserve: ctx.accounts.a_no_reserve.to_account_info(),
            user_yes: a_yes_info,
            user_no: a_no_info,
            yes_mint: ctx.accounts.a_yes_mint.to_account_info(),
            no_mint: ctx.accounts.a_no_mint.to_account_info(),
            collateral_reserve: ctx.accounts.a_collateral_reserve.to_account_info(),
            token_program: ctx.accounts.token_program.to_account_info(),
        },
        swap_a_in,
        // Slippage is enforced on the total A stake below, not the inner swap leg.
        1,
        !condition_yes,
        user_active_cond,
    )?;
    let total_cond_stake = user_active_cond.amount.saturating_sub(active_before);
    require!(total_cond_stake > 0, SequiturError::ZeroOutput);
    require!(total_cond_stake >= min_a_out, SequiturError::SlippageExceeded);

    // Step 3: Deploy full amplified A stake into Market B | condition.
    let (wanted_b, unwanted_b) = if target_b_yes {
        (&mut ctx.accounts.user_b_yes, &mut ctx.accounts.user_b_no)
    } else {
        (&mut ctx.accounts.user_b_no, &mut ctx.accounts.user_b_yes)
    };
    let wanted_before = wanted_b.amount;

    let swap_b_in = buy_and_track(
        BuyOutcomeArgs {
            pm_amm_program: ctx.accounts.pm_amm_program.to_account_info(),
            user: ctx.accounts.user.to_account_info(),
            market: ctx.accounts.market_b.to_account_info(),
            pool: ctx.accounts.pool_b.to_account_info(),
            collateral_reserve: ctx.accounts.b_collateral_reserve.to_account_info(),
            yes_mint: ctx.accounts.b_yes_mint.to_account_info(),
            no_mint: ctx.accounts.b_no_mint.to_account_info(),
            user_collateral: active_cond_info,
            user_yes: b_yes_info.clone(),
            user_no: b_no_info.clone(),
            collateral_mint: active_cond_mint,
            token_program: ctx.accounts.token_program.to_account_info(),
            collateral_token_program: ctx.accounts.token_program.to_account_info(),
        },
        total_cond_stake,
        unwanted_b,
    )?;
    require!(swap_b_in > 0, SequiturError::ZeroOutput);

    // Step 4: Swap unwanted B side into target B side.
    let swapped_b_out = swap_and_track(
        SwapArgs {
            pm_amm_program: ctx.accounts.pm_amm_program.to_account_info(),
            user: ctx.accounts.user.to_account_info(),
            market: ctx.accounts.market_b.to_account_info(),
            pool: ctx.accounts.pool_b.to_account_info(),
            yes_reserve: ctx.accounts.b_yes_reserve.to_account_info(),
            no_reserve: ctx.accounts.b_no_reserve.to_account_info(),
            user_yes: b_yes_info,
            user_no: b_no_info,
            yes_mint: ctx.accounts.b_yes_mint.to_account_info(),
            no_mint: ctx.accounts.b_no_mint.to_account_info(),
            collateral_reserve: ctx.accounts.b_collateral_reserve.to_account_info(),
            token_program: ctx.accounts.token_program.to_account_info(),
        },
        swap_b_in,
        // Slippage is enforced on the total B shares below, not the inner swap leg.
        1,
        !target_b_yes,
        wanted_b,
    )?;
    let total_b_out = wanted_b.amount.saturating_sub(wanted_before);
    require!(swapped_b_out > 0 && total_b_out > 0, SequiturError::ZeroOutput);
    require!(total_b_out >= min_b_out, SequiturError::SlippageExceeded);

    let pair = &mut ctx.accounts.pair;
    pair.total_parlay_volume = pair
        .total_parlay_volume
        .checked_add(amount_usdc)
        .ok_or(SequiturError::MathOverflow)?;
    pair.trade_count = pair
        .trade_count
        .checked_add(1)
        .ok_or(SequiturError::MathOverflow)?;

    emit!(ConditionalTradeExecuted {
        pair_id: pair.pair_id,
        trader: ctx.accounts.user.key(),
        mode: 1,
        condition_yes,
        target_b_yes,
        amount_usdc,
        refund_tokens_kept: 0,
        conditional_shares_out: total_b_out,
    });

    Ok(())
}
