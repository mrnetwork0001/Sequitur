use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{
    C_NO_SEED, C_YES_SEED, MAX_CATEGORY_LEN, MAX_TITLE_LEN, PAIR_SEED, REGISTRY_SEED, VAULT_SEED,
};
use crate::errors::SequiturError;
use crate::pm_amm::accounts::Market;
use crate::state::{ConditionalPair, PairCreated, SequiturRegistry};

/// Open a conditional escrow on top of an existing PREDICT Market A.
/// Permissionless: anyone can create a pair for any open Market A. Users trust
/// Market A's resolver, which the app shows next to every pair.
#[derive(Accounts)]
pub struct CreatePair<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(mut, seeds = [REGISTRY_SEED], bump = registry.bump)]
    pub registry: Box<Account<'info, SequiturRegistry>>,

    #[account(
        init,
        payer = creator,
        space = 8 + ConditionalPair::INIT_SPACE,
        seeds = [PAIR_SEED, (registry.pair_count + 1).to_le_bytes().as_ref()],
        bump,
    )]
    pub pair: Box<Account<'info, ConditionalPair>>,

    /// PREDICT Market A. `Account<Market>` checks it is owned by the PREDICT program.
    #[account(
        constraint = !market_a.resolved @ SequiturError::ConditionAlreadyResolved,
        constraint = market_a.collateral_mint == collateral_mint.key() @ SequiturError::CollateralMismatch,
    )]
    pub market_a: Box<Account<'info, Market>>,

    pub collateral_mint: Box<Account<'info, Mint>>,

    #[account(
        init,
        payer = creator,
        seeds = [C_YES_SEED, pair.key().as_ref()],
        bump,
        mint::decimals = collateral_mint.decimals,
        mint::authority = pair,
    )]
    pub c_yes_mint: Box<Account<'info, Mint>>,

    #[account(
        init,
        payer = creator,
        seeds = [C_NO_SEED, pair.key().as_ref()],
        bump,
        mint::decimals = collateral_mint.decimals,
        mint::authority = pair,
    )]
    pub c_no_mint: Box<Account<'info, Mint>>,

    #[account(
        init,
        payer = creator,
        seeds = [VAULT_SEED, pair.key().as_ref()],
        bump,
        token::mint = collateral_mint,
        token::authority = pair,
    )]
    pub vault: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn create_pair(
    ctx: Context<CreatePair>,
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

    let registry = &mut ctx.accounts.registry;
    registry.pair_count = registry
        .pair_count
        .checked_add(1)
        .ok_or(SequiturError::MathOverflow)?;

    let pair = &mut ctx.accounts.pair;
    pair.pair_id = registry.pair_count;
    pair.creator = ctx.accounts.creator.key();
    pair.collateral_mint = ctx.accounts.collateral_mint.key();
    pair.market_a = ctx.accounts.market_a.key();
    pair.c_yes_mint = ctx.accounts.c_yes_mint.key();
    pair.c_no_mint = ctx.accounts.c_no_mint.key();
    pair.vault = ctx.accounts.vault.key();
    pair.market_b_given_a = Pubkey::default();
    pair.market_b_given_not_a = Pubkey::default();
    pair.market_b = Pubkey::default();
    pair.linked = false;
    pair.featured = false;
    pair.total_split = 0;
    pair.event_a_title = event_a_title;
    pair.event_b_title = event_b_title;
    pair.category = category;
    pair.bump = ctx.bumps.pair;

    emit!(PairCreated {
        pair_id: pair.pair_id,
        pair: pair.key(),
        creator: pair.creator,
        market_a: pair.market_a,
        c_yes_mint: pair.c_yes_mint,
        c_no_mint: pair.c_no_mint,
    });
    Ok(())
}
