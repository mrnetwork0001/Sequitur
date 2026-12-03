use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::Registry;

#[derive(Accounts)]
pub struct InitializeRegistry<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + Registry::INIT_SPACE,
        seeds = [REGISTRY_SEED],
        bump,
    )]
    pub registry: Account<'info, Registry>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<InitializeRegistry>, initial_count: u64) -> Result<()> {
    let registry = &mut ctx.accounts.registry;
    registry.authority = ctx.accounts.authority.key();
    registry.market_count = initial_count;
    registry.bump = ctx.bumps.registry;

    msg!("Registry initialized with count={}", initial_count);
    Ok(())
}

/// Update registry count (admin only)
#[derive(Accounts)]
pub struct SetRegistryCount<'info> {
    #[account(
        constraint = authority.key() == registry.authority @ crate::errors::PmAmmError::Unauthorized,
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [REGISTRY_SEED],
        bump = registry.bump,
    )]
    pub registry: Account<'info, Registry>,
}

pub fn set_count_handler(ctx: Context<SetRegistryCount>, new_count: u64) -> Result<()> {
    ctx.accounts.registry.market_count = new_count;
    msg!("Registry count updated to {}", new_count);
    Ok(())
}
