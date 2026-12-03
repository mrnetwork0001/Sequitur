use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, Token, TokenAccount};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface, transfer_checked,
    TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{Market, Pool};

#[derive(Accounts)]
pub struct Redeem<'info> {
    #[account(mut)]
    pub user: Signer<'info>,

    #[account(
        constraint = market.resolved @ PmAmmError::MarketNotResolved,
    )]
    pub market: Account<'info, Market>,

    #[account(
        mut,
        seeds = [POOL_SEED, market.key().as_ref()],
        bump = pool.bump,
    )]
    pub pool: Account<'info, Pool>,

    #[account(
        mut,
        constraint = collateral_reserve.key() == pool.collateral_reserve,
    )]
    pub collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    /// Pool's YES reserve (read-only — used to compute circulating supply)
    #[account(
        constraint = yes_reserve.key() == pool.yes_reserve,
    )]
    pub yes_reserve: Account<'info, TokenAccount>,

    /// Pool's NO reserve (read-only)
    #[account(
        constraint = no_reserve.key() == pool.no_reserve,
    )]
    pub no_reserve: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = yes_mint.key() == market.yes_mint,
    )]
    pub yes_mint: Account<'info, Mint>,

    #[account(
        mut,
        constraint = no_mint.key() == market.no_mint,
    )]
    pub no_mint: Account<'info, Mint>,

    /// User's YES token account
    #[account(
        mut,
        constraint = user_yes.mint == market.yes_mint,
        constraint = user_yes.owner == user.key(),
    )]
    pub user_yes: Account<'info, TokenAccount>,

    /// User's NO token account
    #[account(
        mut,
        constraint = user_no.mint == market.no_mint,
        constraint = user_no.owner == user.key(),
    )]
    pub user_no: Account<'info, TokenAccount>,

    /// User's collateral token account
    #[account(
        mut,
        constraint = user_collateral.mint == market.collateral_mint,
        constraint = user_collateral.owner == user.key(),
    )]
    pub user_collateral: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        constraint = collateral_mint.key() == market.collateral_mint,
    )]
    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    pub token_program: Program<'info, Token>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<Redeem>) -> Result<()> {
    let market = &ctx.accounts.market;

    // Determine winning token amount + circulating supply
    let (winning_amount, winning_mint, winning_from, winning_circulating) = if market.winning_outcome {
        // YES wins — circulating = total_supply - pool_reserve
        let circ = ctx.accounts.yes_mint.supply
            .checked_sub(ctx.accounts.yes_reserve.amount)
            .ok_or(PmAmmError::MathOverflow)?;
        (
            ctx.accounts.user_yes.amount,
            ctx.accounts.yes_mint.to_account_info(),
            ctx.accounts.user_yes.to_account_info(),
            circ,
        )
    } else {
        let circ = ctx.accounts.no_mint.supply
            .checked_sub(ctx.accounts.no_reserve.amount)
            .ok_or(PmAmmError::MathOverflow)?;
        (
            ctx.accounts.user_no.amount,
            ctx.accounts.no_mint.to_account_info(),
            ctx.accounts.user_no.to_account_info(),
            circ,
        )
    };

    if winning_amount == 0 {
        msg!("No winning tokens to redeem");
        return Ok(());
    }

    // Burn winning tokens
    token::burn(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: winning_mint,
                from: winning_from,
                authority: ctx.accounts.user.to_account_info(),
            },
        ),
        winning_amount,
    )?;

    // === PAYOUT ===
    // Standard case: collateral >= winning_circulating → 1:1 payout (excess stays
    // for LPs via remove_liquidity).
    // Underfunded case: winning_circulating > collateral → pro-rata share so every
    // holder gets (my_tokens / total_circulating) × collateral. Dynamic
    // recomputation per call guarantees fairness even if redeems interleave.
    let collateral_available = ctx.accounts.collateral_reserve.amount;
    let payout = if winning_circulating == 0 || collateral_available >= winning_circulating {
        // Fully solvent: 1:1 (but cap at available as ultimate safety).
        winning_amount.min(collateral_available)
    } else {
        // Pro-rata: payout = winning_amount × collateral / winning_circulating
        let p = (winning_amount as u128)
            .checked_mul(collateral_available as u128)
            .ok_or(PmAmmError::MathOverflow)?
            / (winning_circulating as u128);
        (p as u64).min(collateral_available)
    };

    let market_key = market.key();
    let pool_bump = ctx.accounts.pool.bump;
    let pool_seeds: &[&[u8]] = &[POOL_SEED, market_key.as_ref(), &[pool_bump]];

    if payout > 0 {
        let decimals = ctx.accounts.collateral_mint.decimals;
        transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.collateral_token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.collateral_reserve.to_account_info(),
                    mint: ctx.accounts.collateral_mint.to_account_info(),
                    to: ctx.accounts.user_collateral.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            payout,
            decimals,
        )?;
    }

    // Also burn any losing tokens the user holds
    let (losing_amount, losing_mint, losing_from) = if market.winning_outcome {
        (
            ctx.accounts.user_no.amount,
            ctx.accounts.no_mint.to_account_info(),
            ctx.accounts.user_no.to_account_info(),
        )
    } else {
        (
            ctx.accounts.user_yes.amount,
            ctx.accounts.yes_mint.to_account_info(),
            ctx.accounts.user_yes.to_account_info(),
        )
    };

    if losing_amount > 0 {
        token::burn(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: losing_mint,
                    from: losing_from,
                    authority: ctx.accounts.user.to_account_info(),
                },
            ),
            losing_amount,
        )?;
    }

    msg!("Redeemed: winning_tokens={}, payout={}", winning_amount, payout);

    Ok(())
}
