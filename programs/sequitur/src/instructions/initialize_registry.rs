use anchor_lang::prelude::*;

use crate::constants::REGISTRY_SEED;
use crate::errors::SequiturError;
use crate::state::{ConditionalPair, SequiturRegistry};

#[derive(Accounts)]
pub struct InitializeRegistry<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + SequiturRegistry::INIT_SPACE,
        seeds = [REGISTRY_SEED],
        bump,
    )]
    pub registry: Account<'info, SequiturRegistry>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_registry(ctx: Context<InitializeRegistry>) -> Result<()> {
    let registry = &mut ctx.accounts.registry;
    registry.admin = ctx.accounts.admin.key();
    registry.pair_count = 0;
    registry.bump = ctx.bumps.registry;
    Ok(())
}

/// Admin curation: toggles whether the app lists a pair by default.
/// Purely presentational; it never touches escrowed funds.
#[derive(Accounts)]
pub struct SetFeatured<'info> {
    pub admin: Signer<'info>,

    #[account(
        seeds = [REGISTRY_SEED],
        bump = registry.bump,
        constraint = registry.admin == admin.key() @ SequiturError::NotAdmin,
    )]
    pub registry: Account<'info, SequiturRegistry>,

    #[account(mut)]
    pub pair: Account<'info, ConditionalPair>,
}

pub fn set_featured(ctx: Context<SetFeatured>, featured: bool) -> Result<()> {
    ctx.accounts.pair.featured = featured;
    Ok(())
}
