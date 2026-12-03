use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{CommitterPosition, Vault};

/// Claim your share after the vault has launched.
/// You receive:
///   - YES tokens at fair odds (total / price_yes) proportional to your YES commitment
///   - NO tokens at fair odds (total / price_no) proportional to your NO commitment
///   - LP tokens proportional to your total contribution
#[derive(Accounts)]
pub struct ClaimCommitter<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        seeds = [VAULT_SEED, vault.vault_id.to_le_bytes().as_ref()],
        bump = vault.bump,
        constraint = vault.launched @ PmAmmError::VaultNotLaunchable,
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

    #[account(mut)]
    pub vault_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub vault_no: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub vault_lp: Box<Account<'info, TokenAccount>>,

    #[account(mut)]
    pub user_yes: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub user_no: Box<Account<'info, TokenAccount>>,
    #[account(mut)]
    pub user_lp: Box<Account<'info, TokenAccount>>,

    pub lp_mint: Box<Account<'info, Mint>>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<ClaimCommitter>) -> Result<()> {
    let vault = &ctx.accounts.vault;
    let position = &ctx.accounts.position;

    let total = vault.yes_total.checked_add(vault.no_total)
        .ok_or(PmAmmError::MathOverflow)?;

    // Fair-odds distribution:
    //   User YES tokens = (user_yes_amount / yes_total) * total_yes_tokens_owed
    //   User NO tokens  = (user_no_amount  / no_total)  * total_no_tokens_owed
    //   User LP tokens  = (user_total      / total)     * lp_supply_at_launch

    let user_yes_tokens: u64 = if position.yes_amount > 0 && vault.yes_total > 0 {
        let v = (position.yes_amount as u128)
            .checked_mul(vault.total_yes_tokens_owed as u128)
            .ok_or(PmAmmError::MathOverflow)?
            / (vault.yes_total as u128);
        require!(v <= u64::MAX as u128, PmAmmError::MathOverflow);
        v as u64
    } else { 0 };

    let user_no_tokens: u64 = if position.no_amount > 0 && vault.no_total > 0 {
        let v = (position.no_amount as u128)
            .checked_mul(vault.total_no_tokens_owed as u128)
            .ok_or(PmAmmError::MathOverflow)?
            / (vault.no_total as u128);
        require!(v <= u64::MAX as u128, PmAmmError::MathOverflow);
        v as u64
    } else { 0 };

    // LP tokens: proportional to total contribution (yes + no)
    let user_contribution = position.yes_amount.checked_add(position.no_amount)
        .ok_or(PmAmmError::MathOverflow)?;
    // lp_supply at launch = total - MINIMUM_LIQUIDITY, all held by vault_lp.
    // User's LP share = user_contribution / total * vault_lp.amount
    let vault_lp_balance = ctx.accounts.vault_lp.amount;
    let user_lp_tokens: u64 = {
        let v = (user_contribution as u128)
            .checked_mul(vault_lp_balance as u128)
            .ok_or(PmAmmError::MathOverflow)?
            / (total as u128);
        require!(v <= u64::MAX as u128, PmAmmError::MathOverflow);
        v as u64
    };

    // Transfer with vault PDA as authority
    let vault_id_bytes = vault.vault_id.to_le_bytes();
    let vault_bump = vault.bump;
    let vault_seeds: &[&[u8]] = &[VAULT_SEED, vault_id_bytes.as_ref(), &[vault_bump]];

    if user_yes_tokens > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault_yes.to_account_info(),
                    to: ctx.accounts.user_yes.to_account_info(),
                    authority: ctx.accounts.vault.to_account_info(),
                },
                &[vault_seeds],
            ),
            user_yes_tokens,
        )?;
    }

    if user_no_tokens > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault_no.to_account_info(),
                    to: ctx.accounts.user_no.to_account_info(),
                    authority: ctx.accounts.vault.to_account_info(),
                },
                &[vault_seeds],
            ),
            user_no_tokens,
        )?;
    }

    if user_lp_tokens > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault_lp.to_account_info(),
                    to: ctx.accounts.user_lp.to_account_info(),
                    authority: ctx.accounts.vault.to_account_info(),
                },
                &[vault_seeds],
            ),
            user_lp_tokens,
        )?;
    }

    let position = &mut ctx.accounts.position;
    position.claimed = true;

    msg!("Claimed: {} YES, {} NO, {} LP", user_yes_tokens, user_no_tokens, user_lp_tokens);
    Ok(())
}
