use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface, transfer_checked,
    TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{Market, Pool};

#[derive(Accounts)]
pub struct AddLiquidity<'info> {
    #[account(mut)]
    pub provider: Signer<'info>,

    #[account(
        constraint = !market.resolved @ PmAmmError::MarketAlreadyResolved,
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
        constraint = yes_reserve.key() == pool.yes_reserve,
    )]
    pub yes_reserve: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = no_reserve.key() == pool.no_reserve,
    )]
    pub no_reserve: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = collateral_reserve.key() == pool.collateral_reserve,
    )]
    pub collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        mut,
        constraint = lp_mint.key() == pool.lp_mint,
    )]
    pub lp_mint: Account<'info, Mint>,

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

    #[account(
        mut,
        constraint = provider_collateral.mint == market.collateral_mint,
        constraint = provider_collateral.owner == provider.key(),
    )]
    pub provider_collateral: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        mut,
        constraint = provider_lp.mint == pool.lp_mint,
        constraint = provider_lp.owner == provider.key(),
    )]
    pub provider_lp: Account<'info, TokenAccount>,

    #[account(
        constraint = collateral_mint.key() == market.collateral_mint,
    )]
    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    pub token_program: Program<'info, Token>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
}

pub fn handler(ctx: Context<AddLiquidity>, collateral_amount: u64) -> Result<()> {
    require!(collateral_amount > 0, PmAmmError::ZeroAmount);

    let pool = &ctx.accounts.pool;

    // Calculate proportional increase based on actual reserve (includes fees)
    let old_collateral = ctx.accounts.collateral_reserve.amount;
    require!(old_collateral > 0, PmAmmError::InsufficientLiquidity);

    let ratio_num = collateral_amount as u128;
    let ratio_den = old_collateral as u128;

    // LP tokens to mint = (collateral_amount / total_collateral) * lp_supply
    let lp_supply = ctx.accounts.lp_mint.supply;
    let lp_to_mint_u128 = crate::math::fixed_point::mul_div(lp_supply as u128, ratio_num, ratio_den)?;
    require!(lp_to_mint_u128 <= u64::MAX as u128, PmAmmError::MathOverflow);
    let lp_to_mint = lp_to_mint_u128 as u64;
    require!(lp_to_mint > 0, PmAmmError::SwapAmountTooSmall);

    // Transfer collateral (use actual mint decimals for Token-2022 compat)
    let decimals = ctx.accounts.collateral_mint.decimals;
    transfer_checked(
        CpiContext::new(
            ctx.accounts.collateral_token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.provider_collateral.to_account_info(),
                mint: ctx.accounts.collateral_mint.to_account_info(),
                to: ctx.accounts.collateral_reserve.to_account_info(),
                authority: ctx.accounts.provider.to_account_info(),
            },
        ),
        collateral_amount,
        decimals,
    )?;

    // Mint additional YES and NO tokens proportionally (checked arithmetic)
    let yes_to_mint_u128 = crate::math::fixed_point::mul_div(
        ctx.accounts.yes_reserve.amount as u128, ratio_num, ratio_den,
    )?;
    let no_to_mint_u128 = crate::math::fixed_point::mul_div(
        ctx.accounts.no_reserve.amount as u128, ratio_num, ratio_den,
    )?;
    require!(yes_to_mint_u128 <= u64::MAX as u128, PmAmmError::MathOverflow);
    require!(no_to_mint_u128 <= u64::MAX as u128, PmAmmError::MathOverflow);
    let yes_to_mint = yes_to_mint_u128 as u64;
    let no_to_mint = no_to_mint_u128 as u64;

    let market_key = ctx.accounts.market.key();
    let market_bump = ctx.accounts.market.bump;
    let market_id_bytes = ctx.accounts.market.market_id.to_le_bytes();
    let market_seeds: &[&[u8]] = &[MARKET_SEED, market_id_bytes.as_ref(), &[market_bump]];

    if yes_to_mint > 0 {
        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.yes_mint.to_account_info(),
                    to: ctx.accounts.yes_reserve.to_account_info(),
                    authority: ctx.accounts.market.to_account_info(),
                },
                &[market_seeds],
            ),
            yes_to_mint,
        )?;
    }

    if no_to_mint > 0 {
        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.no_mint.to_account_info(),
                    to: ctx.accounts.no_reserve.to_account_info(),
                    authority: ctx.accounts.market.to_account_info(),
                },
                &[market_seeds],
            ),
            no_to_mint,
        )?;
    }

    // Mint LP tokens
    let pool_bump = pool.bump;
    let pool_seeds: &[&[u8]] = &[POOL_SEED, market_key.as_ref(), &[pool_bump]];

    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.lp_mint.to_account_info(),
                to: ctx.accounts.provider_lp.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            },
            &[pool_seeds],
        ),
        lp_to_mint,
    )?;

    // Update pool state (checked arithmetic)
    let pool = &mut ctx.accounts.pool;
    pool.total_collateral = pool.total_collateral
        .checked_add(collateral_amount)
        .ok_or(PmAmmError::MathOverflow)?;

    // Scale liquidity proportionally (checked)
    let liquidity_delta = crate::math::fixed_point::mul_div(
        pool.liquidity_param, ratio_num, ratio_den,
    )?;
    pool.liquidity_param = pool.liquidity_param
        .checked_add(liquidity_delta)
        .ok_or(PmAmmError::MathOverflow)?;
    if pool.is_dynamic {
        let initial_delta = crate::math::fixed_point::mul_div(
            pool.initial_liquidity, ratio_num, ratio_den,
        )?;
        pool.initial_liquidity = pool.initial_liquidity
            .checked_add(initial_delta)
            .ok_or(PmAmmError::MathOverflow)?;
    }

    msg!("Added liquidity: collateral={}, lp_minted={}", collateral_amount, lp_to_mint);

    Ok(())
}
