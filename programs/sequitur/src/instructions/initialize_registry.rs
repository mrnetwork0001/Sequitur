use anchor_lang::prelude::*;

use crate::constants::SEQUITUR_REGISTRY_SEED;
use crate::state::SequiturRegistry;

#[derive(Accounts)]
pub struct InitializeRegistry<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + SequiturRegistry::INIT_SPACE,
        seeds = [SEQUITUR_REGISTRY_SEED],
        bump,
    )]
    pub registry: Account<'info, SequiturRegistry>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<InitializeRegistry>) -> Result<()> {
    let registry = &mut ctx.accounts.registry;
    registry.authority = ctx.accounts.authority.key();
    registry.pair_count = 0;
    registry.bump = ctx.bumps.registry;
    Ok(())
}
