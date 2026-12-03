use anchor_lang::prelude::*;
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
    transfer_checked, TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{CommitterPosition, Vault};

/// Refund a committer's USDG if the vault expired without launching
/// (e.g. only one side had commitments, or total was below minimum).
#[derive(Accounts)]
pub struct RefundCommit<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        seeds = [VAULT_SEED, vault.vault_id.to_le_bytes().as_ref()],
        bump = vault.bump,
    )]
    pub vault: Box<Account<'info, Vault>>,

    #[account(
        mut,
        seeds = [COMMITTER_SEED, vault.key().as_ref(), user.key().as_ref()],
        bump = position.bump,
        constraint = position.user == user.key(),
        constraint = !position.claimed @ PmAmmError::AlreadyProcessed,
        constraint = !position.refunded @ PmAmmError::AlreadyProcessed,
    )]
    pub position: Box<Account<'info, CommitterPosition>>,

    #[account(
        mut,
        constraint = vault_collateral.key() == vault.collateral_vault,
    )]
    pub vault_collateral: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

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

    pub collateral_token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<RefundCommit>) -> Result<()> {
    let clock = Clock::get()?;
    let vault = &ctx.accounts.vault;
    require!(
        vault.is_refundable(clock.unix_timestamp),
        PmAmmError::VaultNotRefundable
    );

    let total_owed = ctx.accounts.position.yes_amount
        .checked_add(ctx.accounts.position.no_amount)
        .ok_or(PmAmmError::MathOverflow)?;
    require!(total_owed > 0, PmAmmError::ZeroAmount);

    let vault_id_bytes = vault.vault_id.to_le_bytes();
    let vault_bump = vault.bump;
    let vault_seeds: &[&[u8]] = &[VAULT_SEED, vault_id_bytes.as_ref(), &[vault_bump]];
    let decimals = ctx.accounts.collateral_mint.decimals;

    transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.collateral_token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.vault_collateral.to_account_info(),
                mint: ctx.accounts.collateral_mint.to_account_info(),
                to: ctx.accounts.user_collateral.to_account_info(),
                authority: ctx.accounts.vault.to_account_info(),
            },
            &[vault_seeds],
        ),
        total_owed,
        decimals,
    )?;

    let position = &mut ctx.accounts.position;
    position.refunded = true;

    msg!("Refunded {} USDG to {}", total_owed, ctx.accounts.user.key());
    Ok(())
}
