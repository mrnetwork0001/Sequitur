use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, Token, TokenAccount, Transfer};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface, transfer_checked,
    TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::state::{Market, Pool};

#[derive(Accounts)]
pub struct RemoveLiquidity<'info> {
    #[account(mut)]
    pub provider: Signer<'info>,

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
        constraint = provider_yes.mint == market.yes_mint,
        constraint = provider_yes.owner == provider.key(),
    )]
    pub provider_yes: Account<'info, TokenAccount>,

    #[account(
        mut,
        constraint = provider_no.mint == market.no_mint,
        constraint = provider_no.owner == provider.key(),
    )]
    pub provider_no: Account<'info, TokenAccount>,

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

pub fn handler(ctx: Context<RemoveLiquidity>, lp_amount: u64) -> Result<()> {
    require!(lp_amount > 0, PmAmmError::ZeroAmount);

    // LP tokens are locked until resolution — enforces fairness for traders
    // who arrive after the vault launch.
    require!(
        ctx.accounts.market.resolved,
        PmAmmError::LpLockedUntilResolution
    );

    let lp_supply = ctx.accounts.lp_mint.supply;
    require!(lp_supply > 0, PmAmmError::InsufficientLiquidity);

    // Calculate proportional share (checked arithmetic)
    let ratio_num = lp_amount as u128;
    let ratio_den = lp_supply as u128;

    let yes_out_u128 = crate::math::fixed_point::mul_div(
        ctx.accounts.yes_reserve.amount as u128, ratio_num, ratio_den,
    )?;
    let no_out_u128 = crate::math::fixed_point::mul_div(
        ctx.accounts.no_reserve.amount as u128, ratio_num, ratio_den,
    )?;
    let collateral_out_u128 = crate::math::fixed_point::mul_div(
        ctx.accounts.collateral_reserve.amount as u128, ratio_num, ratio_den,
    )?;
    require!(yes_out_u128 <= u64::MAX as u128, PmAmmError::MathOverflow);
    require!(no_out_u128 <= u64::MAX as u128, PmAmmError::MathOverflow);
    require!(collateral_out_u128 <= u64::MAX as u128, PmAmmError::MathOverflow);
    let yes_out = yes_out_u128 as u64;
    let no_out = no_out_u128 as u64;
    let collateral_out = collateral_out_u128 as u64;

    // === SOLVENCY CHECK (H4 fix, refined) ===
    // After withdrawal the pool must still be able to pay 1 USDG per circulating
    // winning token. A circulating YES+NO PAIR can always be merged back to 1 USDG
    // (1 YES + 1 NO = 1 USDG), so the *effective* liability is max(Y, N) − min(Y, N)
    // only if the pool can absorb the merged pairs — equivalently:
    //   solvency requires:  collateral + min(Y_circ, N_circ) >= max(Y_circ, N_circ)
    // because min(Y, N) USDG can be reclaimed from holders via sell_outcome_tokens,
    // leaving |Y - N| single-sided tokens that must be backed by collateral.
    let new_collateral_reserve = ctx.accounts.collateral_reserve.amount
        .checked_sub(collateral_out)
        .ok_or(PmAmmError::MathOverflow)?;
    let yes_reserve_after = ctx.accounts.yes_reserve.amount.checked_sub(yes_out)
        .ok_or(PmAmmError::MathOverflow)?;
    let no_reserve_after = ctx.accounts.no_reserve.amount.checked_sub(no_out)
        .ok_or(PmAmmError::MathOverflow)?;
    let yes_circulating = ctx.accounts.yes_mint.supply.checked_sub(yes_reserve_after)
        .ok_or(PmAmmError::MathOverflow)?;
    let no_circulating = ctx.accounts.no_mint.supply.checked_sub(no_reserve_after)
        .ok_or(PmAmmError::MathOverflow)?;
    let min_circ = yes_circulating.min(no_circulating);
    let max_circ = yes_circulating.max(no_circulating);
    let unhedged = max_circ.checked_sub(min_circ).ok_or(PmAmmError::MathOverflow)?;
    require!(
        new_collateral_reserve >= unhedged,
        PmAmmError::InsufficientCollateral
    );

    let market_key = ctx.accounts.market.key();
    let pool_bump = ctx.accounts.pool.bump;
    let pool_seeds: &[&[u8]] = &[POOL_SEED, market_key.as_ref(), &[pool_bump]];

    // Burn LP tokens
    token::burn(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.lp_mint.to_account_info(),
                from: ctx.accounts.provider_lp.to_account_info(),
                authority: ctx.accounts.provider.to_account_info(),
            },
        ),
        lp_amount,
    )?;

    // === Atomic pair-merge optimization ===
    // The pool's own yes_reserve + no_reserve contains paired tokens that are
    // "virtual" (minted at init, not backed by user deposits). When an LP withdraws,
    // we can burn min(yes_out, no_out) of these pairs directly from the pool without
    // any USDG cost — this avoids giving the LP tokens that may become stranded.
    // The LP only receives the UNHEDGED excess (|yes_out - no_out|) of the majority side.
    let pair_burn = yes_out.min(no_out);
    let yes_to_lp = yes_out.saturating_sub(pair_burn);
    let no_to_lp = no_out.saturating_sub(pair_burn);

    // Burn paired YES + NO from pool's own reserves (pool PDA is the token account owner)
    if pair_burn > 0 {
        token::burn(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: ctx.accounts.yes_mint.to_account_info(),
                    from: ctx.accounts.yes_reserve.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            pair_burn,
        )?;
        token::burn(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: ctx.accounts.no_mint.to_account_info(),
                    from: ctx.accounts.no_reserve.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            pair_burn,
        )?;
    }

    // Transfer only the unhedged excess of YES to provider
    if yes_to_lp > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.yes_reserve.to_account_info(),
                    to: ctx.accounts.provider_yes.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            yes_to_lp,
        )?;
    }

    // Transfer only the unhedged excess of NO to provider
    if no_to_lp > 0 {
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.no_reserve.to_account_info(),
                    to: ctx.accounts.provider_no.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            no_to_lp,
        )?;
    }

    // Transfer collateral to provider (via Token-2022 interface, actual decimals)
    if collateral_out > 0 {
        let decimals = ctx.accounts.collateral_mint.decimals;
        transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.collateral_token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.collateral_reserve.to_account_info(),
                    mint: ctx.accounts.collateral_mint.to_account_info(),
                    to: ctx.accounts.provider_collateral.to_account_info(),
                    authority: ctx.accounts.pool.to_account_info(),
                },
                &[pool_seeds],
            ),
            collateral_out,
            decimals,
        )?;
    }

    // Update pool state (checked arithmetic)
    let pool = &mut ctx.accounts.pool;
    let liquidity_delta = crate::math::fixed_point::mul_div(
        pool.liquidity_param, ratio_num, ratio_den,
    )?;
    pool.liquidity_param = pool.liquidity_param
        .checked_sub(liquidity_delta)
        .ok_or(PmAmmError::MathOverflow)?;
    if pool.is_dynamic {
        let initial_delta = crate::math::fixed_point::mul_div(
            pool.initial_liquidity, ratio_num, ratio_den,
        )?;
        pool.initial_liquidity = pool.initial_liquidity
            .checked_sub(initial_delta)
            .ok_or(PmAmmError::MathOverflow)?;
    }
    pool.total_collateral = pool.total_collateral.saturating_sub(collateral_out);

    msg!(
        "Removed liquidity: lp_burned={}, yes={}, no={}, collateral={}",
        lp_amount,
        yes_out,
        no_out,
        collateral_out
    );

    Ok(())
}
