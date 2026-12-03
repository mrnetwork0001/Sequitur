use anchor_lang::prelude::*;
use anchor_spl::token::Token;
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{Vault, MIN_COMMIT_DURATION_SECONDS, MAX_COMMIT_DURATION_SECONDS};

#[derive(Accounts)]
#[instruction(vault_id: u64)]
pub struct InitializeVault<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + Vault::INIT_SPACE,
        seeds = [VAULT_SEED, vault_id.to_le_bytes().as_ref()],
        bump,
    )]
    pub vault: Box<Account<'info, Vault>>,

    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    /// Token account holding all committed USDG until launch/refund.
    /// Pre-created by the client (needs Token-2022 extensions sizing)
    #[account(
        mut,
        token::mint = collateral_mint,
        token::authority = vault,
        token::token_program = collateral_token_program,
    )]
    pub collateral_vault: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn handler(
    ctx: Context<InitializeVault>,
    vault_id: u64,
    resolution_time: i64,
    title: String,
    commit_duration_seconds: i64,
) -> Result<()> {
    let clock = Clock::get()?;
    require!(title.len() <= 128, PmAmmError::InvalidInput);
    require!(
        commit_duration_seconds >= MIN_COMMIT_DURATION_SECONDS
            && commit_duration_seconds <= MAX_COMMIT_DURATION_SECONDS,
        PmAmmError::InvalidInput
    );
    require!(
        resolution_time > clock.unix_timestamp + commit_duration_seconds,
        PmAmmError::InvalidResolutionTime
    );

    let vault = &mut ctx.accounts.vault;
    vault.authority = ctx.accounts.authority.key();
    vault.collateral_mint = ctx.accounts.collateral_mint.key();
    vault.collateral_vault = ctx.accounts.collateral_vault.key();
    vault.commit_end_time = clock.unix_timestamp + commit_duration_seconds;
    vault.resolution_time = resolution_time;
    vault.yes_total = 0;
    vault.no_total = 0;
    vault.launched = false;
    vault.vault_id = vault_id;
    vault.title = title;
    vault.total_yes_tokens_owed = 0;
    vault.total_no_tokens_owed = 0;
    vault.bump = ctx.bumps.vault;

    msg!("Vault #{} initialized, commit ends at {}", vault_id, vault.commit_end_time);
    Ok(())
}
