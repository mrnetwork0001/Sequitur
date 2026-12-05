use anchor_lang::prelude::*;

use crate::errors::SequiturError;
use crate::pm_amm::accounts::Market;
use crate::state::{ConditionalPair, MarketsLinked};

/// Record the PREDICT markets that price B in each world. They must already
/// exist with the right collateral: B|A in cA_YES, B|not-A in cA_NO, and the
/// optional standalone B in the pair's collateral. Both branch markets must be
/// resolved by the pair creator so one party answers "did B happen" in both
/// worlds. One-time, creator only.
#[derive(Accounts)]
pub struct LinkMarkets<'info> {
    pub creator: Signer<'info>,

    #[account(
        mut,
        constraint = pair.creator == creator.key() @ SequiturError::NotCreator,
        constraint = !pair.linked @ SequiturError::AlreadyLinked,
    )]
    pub pair: Box<Account<'info, ConditionalPair>>,

    #[account(
        constraint = market_b_given_a.collateral_mint == pair.c_yes_mint
            @ SequiturError::InvalidBranchACollateral,
        constraint = market_b_given_a.authority == creator.key()
            @ SequiturError::BranchAuthorityMismatch,
    )]
    pub market_b_given_a: Box<Account<'info, Market>>,

    #[account(
        constraint = market_b_given_not_a.collateral_mint == pair.c_no_mint
            @ SequiturError::InvalidBranchNotACollateral,
        constraint = market_b_given_not_a.authority == creator.key()
            @ SequiturError::BranchAuthorityMismatch,
    )]
    pub market_b_given_not_a: Box<Account<'info, Market>>,

    #[account(
        constraint = market_b.collateral_mint == pair.collateral_mint
            @ SequiturError::InvalidUnconditionalCollateral,
    )]
    pub market_b: Option<Box<Account<'info, Market>>>,
}

pub fn link_markets(ctx: Context<LinkMarkets>) -> Result<()> {
    let b_a = ctx.accounts.market_b_given_a.key();
    let b_not_a = ctx.accounts.market_b_given_not_a.key();
    let b = ctx
        .accounts
        .market_b
        .as_ref()
        .map(|m| m.key())
        .unwrap_or_default();

    let pair = &mut ctx.accounts.pair;
    require!(
        b_a != b_not_a && b_a != pair.market_a && b_not_a != pair.market_a,
        SequiturError::DuplicateMarkets
    );

    pair.market_b_given_a = b_a;
    pair.market_b_given_not_a = b_not_a;
    pair.market_b = b;
    pair.linked = true;

    emit!(MarketsLinked {
        pair_id: pair.pair_id,
        market_b_given_a: b_a,
        market_b_given_not_a: b_not_a,
        market_b: b,
    });
    Ok(())
}
