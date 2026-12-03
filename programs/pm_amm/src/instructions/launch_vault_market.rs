use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount, Transfer};
use anchor_spl::token_interface::{
    Mint as InterfaceMint, TokenAccount as InterfaceTokenAccount, TokenInterface,
    transfer_checked, TransferChecked,
};

use crate::constants::*;
use crate::errors::PmAmmError;
use crate::math::{fixed_point, invariant};
use crate::state::{Market, Pool, Registry, Vault, VAULT_LP_FEE_BPS};

/// Launch the market from a completed vault.
/// Anyone can call this after commit_end_time if both sides have commitments.
/// The LP tokens are minted to the vault PDA (which holds them for committers to claim).
#[derive(Accounts)]
pub struct LaunchVaultMarket<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        mut,
        seeds = [VAULT_SEED, vault.vault_id.to_le_bytes().as_ref()],
        bump = vault.bump,
    )]
    pub vault: Box<Account<'info, Vault>>,

    #[account(
        mut,
        seeds = [REGISTRY_SEED],
        bump = registry.bump,
    )]
    pub registry: Box<Account<'info, Registry>>,

    #[account(
        init,
        payer = payer,
        space = 8 + Market::INIT_SPACE,
        seeds = [MARKET_SEED, (registry.market_count + 1).to_le_bytes().as_ref()],
        bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        init,
        payer = payer,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = market,
        seeds = [YES_MINT_SEED, market.key().as_ref()],
        bump,
    )]
    pub yes_mint: Box<Account<'info, Mint>>,

    #[account(
        init,
        payer = payer,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = market,
        seeds = [NO_MINT_SEED, market.key().as_ref()],
        bump,
    )]
    pub no_mint: Box<Account<'info, Mint>>,

    #[account(
        init,
        payer = payer,
        space = 8 + Pool::INIT_SPACE,
        seeds = [POOL_SEED, market.key().as_ref()],
        bump,
    )]
    pub pool: Box<Account<'info, Pool>>,

    #[account(
        init,
        payer = payer,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = pool,
        seeds = [LP_MINT_SEED, pool.key().as_ref()],
        bump,
    )]
    pub lp_mint: Box<Account<'info, Mint>>,

    #[account(
        init,
        payer = payer,
        token::mint = yes_mint,
        token::authority = pool,
    )]
    pub yes_reserve: Box<Account<'info, TokenAccount>>,

    #[account(
        init,
        payer = payer,
        token::mint = no_mint,
        token::authority = pool,
    )]
    pub no_reserve: Box<Account<'info, TokenAccount>>,

    /// Pool collateral reserve — pre-created by caller (needs Token-2022 extensions)
    #[account(
        mut,
        token::mint = collateral_mint,
        token::authority = pool,
        token::token_program = collateral_token_program,
    )]
    pub collateral_reserve: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        mut,
        constraint = vault_collateral.key() == vault.collateral_vault,
    )]
    pub vault_collateral: Box<InterfaceAccount<'info, InterfaceTokenAccount>>,

    #[account(
        constraint = collateral_mint.key() == vault.collateral_mint,
    )]
    pub collateral_mint: Box<InterfaceAccount<'info, InterfaceMint>>,

    /// Vault's LP token account — receives LP tokens at launch (held for committer claims)
    #[account(
        init,
        payer = payer,
        associated_token::mint = lp_mint,
        associated_token::authority = vault,
    )]
    pub vault_lp: Box<Account<'info, TokenAccount>>,

    /// Vault's YES token account — for fair-odds distribution to YES committers
    #[account(
        init,
        payer = payer,
        associated_token::mint = yes_mint,
        associated_token::authority = vault,
    )]
    pub vault_yes: Box<Account<'info, TokenAccount>>,

    /// Vault's NO token account
    #[account(
        init,
        payer = payer,
        associated_token::mint = no_mint,
        associated_token::authority = vault,
    )]
    pub vault_no: Box<Account<'info, TokenAccount>>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
    pub collateral_token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub rent: Sysvar<'info, Rent>,
}

pub fn handler(ctx: Context<LaunchVaultMarket>) -> Result<()> {
    let clock = Clock::get()?;
    let vault = &ctx.accounts.vault;
    require!(vault.can_launch(clock.unix_timestamp), PmAmmError::VaultNotLaunchable);

    let total = vault.yes_total
        .checked_add(vault.no_total)
        .ok_or(PmAmmError::MathOverflow)?;

    // Compute initial price in bps: yes_total / total
    // Use u128 to avoid overflow in intermediate multiplication
    let initial_price_bps = ((vault.yes_total as u128) * 10_000 / (total as u128)) as u16;
    // Clamp to (1, 9999) — edge cases where one side is near-zero
    let initial_price_bps = initial_price_bps.max(1).min(9_999);

    // Fair-odds token distribution:
    //   yes committers collectively get: yes_total / P_yes = yes_total * total / yes_total = total tokens
    //   no committers collectively get: no_total / P_no = total tokens
    // Both sides should get the same total number of tokens (= total USDG) in aggregate
    // because each side pays their fair share and the market is zero-sum.
    // This means mint `total` YES to vault_yes (for YES committers to claim)
    // and `total` NO to vault_no.
    let total_yes_tokens_owed = total;
    let total_no_tokens_owed = total;

    // === Market ID: auto-increment from registry ===
    let registry = &mut ctx.accounts.registry;
    registry.market_count = registry.market_count.checked_add(1)
        .ok_or(PmAmmError::MathOverflow)?;
    let market_id = registry.market_count;

    // === Init Market ===
    let market = &mut ctx.accounts.market;
    market.authority = vault.authority; // creator of the vault = market authority
    market.yes_mint = ctx.accounts.yes_mint.key();
    market.no_mint = ctx.accounts.no_mint.key();
    market.collateral_mint = ctx.accounts.collateral_mint.key();
    market.resolution_time = vault.resolution_time;
    market.resolved = false;
    market.winning_outcome = false;
    market.outcome_set = false;
    market.market_id = market_id;
    market.title = vault.title.clone();
    market.bump = ctx.bumps.market;

    // === Transfer vault collateral to pool's collateral_reserve ===
    let vault_id_bytes = vault.vault_id.to_le_bytes();
    let vault_bump = vault.bump;
    let vault_seeds: &[&[u8]] = &[VAULT_SEED, vault_id_bytes.as_ref(), &[vault_bump]];

    let decimals = ctx.accounts.collateral_mint.decimals;
    let balance_before = ctx.accounts.collateral_reserve.amount;
    transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.collateral_token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.vault_collateral.to_account_info(),
                mint: ctx.accounts.collateral_mint.to_account_info(),
                to: ctx.accounts.collateral_reserve.to_account_info(),
                authority: ctx.accounts.vault.to_account_info(),
            },
            &[vault_seeds],
        ),
        total,
        decimals,
    )?;
    ctx.accounts.collateral_reserve.reload()?;
    let actual_received = ctx.accounts.collateral_reserve.amount
        .checked_sub(balance_before)
        .ok_or(PmAmmError::MathOverflow)?;
    require!(actual_received > MINIMUM_LIQUIDITY, PmAmmError::InsufficientLiquidity);

    // === Compute pool reserves at initial price ===
    let liquidity = fixed_point::to_scaled(actual_received);
    let initial_price_scaled = (initial_price_bps as u128) * SCALE / 10_000;
    let (x_reserve, y_reserve) = invariant::compute_reserves(initial_price_scaled, liquidity)?;
    let x_tokens = fixed_point::from_scaled(x_reserve);
    let y_tokens = fixed_point::from_scaled(y_reserve);

    let market_key = market.key();
    let market_bump = market.bump;
    let market_id_bytes = market.market_id.to_le_bytes();
    let market_seeds: &[&[u8]] = &[MARKET_SEED, market_id_bytes.as_ref(), &[market_bump]];

    // Mint YES to pool reserve (pool's own inventory for AMM)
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
        x_tokens,
    )?;
    // Mint NO to pool reserve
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
        y_tokens,
    )?;

    // Mint YES to vault_yes (for YES committers to claim)
    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.yes_mint.to_account_info(),
                to: ctx.accounts.vault_yes.to_account_info(),
                authority: ctx.accounts.market.to_account_info(),
            },
            &[market_seeds],
        ),
        total_yes_tokens_owed,
    )?;
    // Mint NO to vault_no
    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.no_mint.to_account_info(),
                to: ctx.accounts.vault_no.to_account_info(),
                authority: ctx.accounts.market.to_account_info(),
            },
            &[market_seeds],
        ),
        total_no_tokens_owed,
    )?;

    // === Mint LP tokens to vault_lp ===
    // All LP goes to vault (committers claim their proportional share via claim instruction).
    // LP supply = actual_received - MINIMUM_LIQUIDITY (same pattern as initialize_pool)
    let lp_total = actual_received.checked_sub(MINIMUM_LIQUIDITY)
        .ok_or(PmAmmError::InsufficientLiquidity)?;
    let pool_bump = ctx.bumps.pool;
    let pool_seeds: &[&[u8]] = &[POOL_SEED, market_key.as_ref(), &[pool_bump]];
    token::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.lp_mint.to_account_info(),
                to: ctx.accounts.vault_lp.to_account_info(),
                authority: ctx.accounts.pool.to_account_info(),
            },
            &[pool_seeds],
        ),
        lp_total,
    )?;

    // === Init Pool ===
    let pool = &mut ctx.accounts.pool;
    pool.market = market_key;
    pool.yes_reserve = ctx.accounts.yes_reserve.key();
    pool.no_reserve = ctx.accounts.no_reserve.key();
    pool.collateral_reserve = ctx.accounts.collateral_reserve.key();
    pool.lp_mint = ctx.accounts.lp_mint.key();
    pool.liquidity_param = liquidity;
    pool.initial_liquidity = liquidity;
    pool.creation_time = clock.unix_timestamp;
    pool.maturity_time = vault.resolution_time;
    // Static variant (L fixed). Dynamic would require continuous LP withdrawal
    // to avoid leaking time-decay value to the first trader; we don't have a
    // keeper for that yet, so Static is strictly better for LPs here.
    pool.is_dynamic = false;
    pool.total_collateral = actual_received;
    pool.fee_bps = VAULT_LP_FEE_BPS;
    pool.bump = pool_bump;

    // === Mark vault as launched ===
    let vault = &mut ctx.accounts.vault;
    vault.launched = true;
    vault.total_yes_tokens_owed = total_yes_tokens_owed;
    vault.total_no_tokens_owed = total_no_tokens_owed;

    msg!(
        "Launched market #{} from vault #{}, P_init = {} bps, L = {}",
        market_id, vault.vault_id, initial_price_bps, actual_received
    );
    Ok(())
}

// Suppress unused warning (Transfer is imported via token:: but not used in this file)
#[allow(dead_code)]
fn _t(_: Transfer) {}
