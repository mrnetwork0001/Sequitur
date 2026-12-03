use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
    transfer_checked, TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{CommitterPosition, Vault, MIN_COMMIT};

#[derive(Accounts)]
pub struct Commit<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        mut,
        seeds = [VAULT_SEED, vault.vault_id.to_le_bytes().as_ref()],
        bump = vault.bump,
    )]
    pub vault: Box<Account<'info, Vault>>,

    #[account(
        init_if_needed,
        payer = user,
        space = 8 + CommitterPosition::INIT_SPACE,
        seeds = [COMMITTER_SEED, vault.key().as_ref(), user.key().as_ref()],
        bump,
    )]
    pub position: Box<Account<'info, CommitterPosition>>,

    #[account(
        mut,
        constraint = collateral_vault.key() == vault.collateral_vault,
    )]
    pub collateral_vault: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        mut,
        constraint = user_collateral.mint == vault.collateral_mint,
        constraint = user_collateral.owner == user.key(),
    )]
    pub user_collateral: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        constraint = collateral_mint.key() == vault.collateral_mint,
    )]
    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    pub system_program: Program<'info, System>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
}

fn do_commit(ctx: Context<Commit>, amount: u64, is_yes: bool) -> Result<()> {
    require!(amount >= MIN_COMMIT, PmAmmError::CommitBelowMinimum);

    let clock = Clock::get()?;
    require!(
        ctx.accounts.vault.is_commit_phase(clock.unix_timestamp),
        PmAmmError::VaultCommitPhaseEnded
    );

    // Transfer USDG from user to vault's collateral account
    let decimals = ctx.accounts.collateral_mint.decimals;
    let balance_before = ctx.accounts.collateral_vault.amount;
    transfer_checked(
        CpiContext::new(
            ctx.accounts.collateral_token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.user_collateral.to_account_info(),
                mint: ctx.accounts.collateral_mint.to_account_info(),
                to: ctx.accounts.collateral_vault.to_account_info(),
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        amount,
        decimals,
    )?;
    ctx.accounts.collateral_vault.reload()?;
    let actual_received = ctx.accounts.collateral_vault.amount
        .checked_sub(balance_before)
        .ok_or(PmAmmError::MathOverflow)?;
    require!(actual_received >= MIN_COMMIT, PmAmmError::CommitBelowMinimum);

    let position = &mut ctx.accounts.position;
    // Initialize position if first commit
    if position.user == Pubkey::default() {
        position.vault = ctx.accounts.vault.key();
        position.user = ctx.accounts.user.key();
        position.bump = ctx.bumps.position;
    }

    let vault = &mut ctx.accounts.vault;
    if is_yes {
        position.yes_amount = position.yes_amount.checked_add(actual_received)
            .ok_or(PmAmmError::MathOverflow)?;
        vault.yes_total = vault.yes_total.checked_add(actual_received)
            .ok_or(PmAmmError::MathOverflow)?;
    } else {
        position.no_amount = position.no_amount.checked_add(actual_received)
            .ok_or(PmAmmError::MathOverflow)?;
        vault.no_total = vault.no_total.checked_add(actual_received)
            .ok_or(PmAmmError::MathOverflow)?;
    }

    msg!("Committed {} to {}", actual_received, if is_yes { "YES" } else { "NO" });
    Ok(())
}

pub fn commit_yes_handler(ctx: Context<Commit>, amount: u64) -> Result<()> {
    do_commit(ctx, amount, true)
}

pub fn commit_no_handler(ctx: Context<Commit>, amount: u64) -> Result<()> {
    do_commit(ctx, amount, false)
}
