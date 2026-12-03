use anchor_lang::prelude::*;
use pm_amm::state::Market;

use crate::constants::{
    CONDITIONAL_PAIR_SEED, MAX_CATEGORY_LEN, MAX_TITLE_LEN, SEQUITUR_REGISTRY_SEED,
};
use crate::errors::SequiturError;
use crate::state::{ConditionalPair, PairCreated, SequiturRegistry};

#[derive(Accounts)]
pub struct CreateConditionalPair<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [SEQUITUR_REGISTRY_SEED],
        bump = registry.bump,
    )]
    pub registry: Box<Account<'info, SequiturRegistry>>,

    #[account(
        init,
        payer = authority,
        space = 8 + ConditionalPair::INIT_SPACE,
        seeds = [
            CONDITIONAL_PAIR_SEED,
            (registry.pair_count + 1).to_le_bytes().as_ref()
        ],
        bump,
    )]
    pub pair: Box<Account<'info, ConditionalPair>>,

    /// Base Event A pm-AMM market (collateral = USDC/USDG).
    pub market_a: Box<Account<'info, Market>>,

    /// Conditional market B | A=YES (collateral = market_a.yes_mint).
    pub market_b_given_a: Box<Account<'info, Market>>,

    /// Conditional market B | A=NO (collateral = market_a.no_mint).
    pub market_b_given_not_a: Box<Account<'info, Market>>,

    /// Optional standalone Market B (collateral = USDC/USDG) for Bayes arbitrage comparison.
    pub market_b_unconditional: Option<Box<Account<'info, Market>>>,

    pub system_program: Program<'info, System>,
}

pub fn handler(
    ctx: Context<CreateConditionalPair>,
    event_a_title: String,
    event_b_title: String,
    category: String,
) -> Result<()> {
    require!(
        event_a_title.len() <= MAX_TITLE_LEN
            && event_b_title.len() <= MAX_TITLE_LEN
            && category.len() <= MAX_CATEGORY_LEN,
        SequiturError::StringTooLong
    );

    let market_a = &ctx.accounts.market_a;
    let market_b_a = &ctx.accounts.market_b_given_a;
    let market_b_not_a = &ctx.accounts.market_b_given_not_a;

    require!(
        market_a.key() != market_b_a.key()
            && market_a.key() != market_b_not_a.key()
            && market_b_a.key() != market_b_not_a.key(),
        SequiturError::DuplicateMarkets
    );
    require!(
        market_b_a.collateral_mint == market_a.yes_mint,
        SequiturError::InvalidBranchACollateral
    );
    require!(
        market_b_not_a.collateral_mint == market_a.no_mint,
        SequiturError::InvalidBranchNotACollateral
    );

    let uncond_key = if let Some(ref market_b_uncond) = ctx.accounts.market_b_unconditional {
        require!(
            market_b_uncond.collateral_mint == market_a.collateral_mint,
            SequiturError::InvalidUnconditionalCollateral
        );
        market_b_uncond.key()
    } else {
        Pubkey::default()
    };

    let registry = &mut ctx.accounts.registry;
    registry.pair_count = registry
        .pair_count
        .checked_add(1)
        .ok_or(SequiturError::MathOverflow)?;
    let pair_id = registry.pair_count;

    let pair = &mut ctx.accounts.pair;
    pair.pair_id = pair_id;
    pair.authority = ctx.accounts.authority.key();
    pair.collateral_mint = market_a.collateral_mint;
    pair.market_a = market_a.key();
    pair.market_b_given_a = market_b_a.key();
    pair.market_b_given_not_a = market_b_not_a.key();
    pair.market_b_unconditional = uncond_key;
    pair.total_protected_volume = 0;
    pair.total_parlay_volume = 0;
    pair.trade_count = 0;
    pair.event_a_title = event_a_title.clone();
    pair.event_b_title = event_b_title.clone();
    pair.category = category;
    pair.bump = ctx.bumps.pair;

    emit!(PairCreated {
        pair_id,
        pair: pair.key(),
        market_a: pair.market_a,
        market_b_given_a: pair.market_b_given_a,
        market_b_given_not_a: pair.market_b_given_not_a,
        market_b_unconditional: uncond_key,
        event_a_title,
        event_b_title,
    });

    Ok(())
}
