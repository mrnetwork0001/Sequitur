use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

/// Bundle of accounts needed for CPI into `pm_amm::buy_outcome_tokens`.
pub struct BuyOutcomeArgs<'info> {
    pub pm_amm_program: AccountInfo<'info>,
    pub user: AccountInfo<'info>,
    pub market: AccountInfo<'info>,
    pub pool: AccountInfo<'info>,
    pub collateral_reserve: AccountInfo<'info>,
    pub yes_mint: AccountInfo<'info>,
    pub no_mint: AccountInfo<'info>,
    pub user_collateral: AccountInfo<'info>,
    pub user_yes: AccountInfo<'info>,
    pub user_no: AccountInfo<'info>,
    pub collateral_mint: AccountInfo<'info>,
    pub token_program: AccountInfo<'info>,
    pub collateral_token_program: AccountInfo<'info>,
}

/// Bundle of accounts needed for CPI into `pm_amm::swap`.
pub struct SwapArgs<'info> {
    pub pm_amm_program: AccountInfo<'info>,
    pub user: AccountInfo<'info>,
    pub market: AccountInfo<'info>,
    pub pool: AccountInfo<'info>,
    pub yes_reserve: AccountInfo<'info>,
    pub no_reserve: AccountInfo<'info>,
    pub user_yes: AccountInfo<'info>,
    pub user_no: AccountInfo<'info>,
    pub yes_mint: AccountInfo<'info>,
    pub no_mint: AccountInfo<'info>,
    pub collateral_reserve: AccountInfo<'info>,
    pub token_program: AccountInfo<'info>,
}

/// Bundle of accounts needed for CPI into `pm_amm::redeem`.
pub struct RedeemArgs<'info> {
    pub pm_amm_program: AccountInfo<'info>,
    pub user: AccountInfo<'info>,
    pub market: AccountInfo<'info>,
    pub pool: AccountInfo<'info>,
    pub collateral_reserve: AccountInfo<'info>,
    pub yes_reserve: AccountInfo<'info>,
    pub no_reserve: AccountInfo<'info>,
    pub yes_mint: AccountInfo<'info>,
    pub no_mint: AccountInfo<'info>,
    pub user_yes: AccountInfo<'info>,
    pub user_no: AccountInfo<'info>,
    pub user_collateral: AccountInfo<'info>,
    pub collateral_mint: AccountInfo<'info>,
    pub token_program: AccountInfo<'info>,
    pub collateral_token_program: AccountInfo<'info>,
}

/// Execute `pm_amm::buy_outcome_tokens` via CPI and return net tokens minted on `tracked_user_account`.
pub fn buy_and_track<'info>(
    args: BuyOutcomeArgs<'info>,
    collateral_amount: u64,
    tracked_user_account: &mut Account<'info, TokenAccount>,
) -> Result<u64> {
    let before = tracked_user_account.amount;
    let cpi_accounts = pm_amm::cpi::accounts::BuyOutcomeTokens {
        user: args.user,
        market: args.market,
        pool: args.pool,
        collateral_reserve: args.collateral_reserve,
        yes_mint: args.yes_mint,
        no_mint: args.no_mint,
        user_collateral: args.user_collateral,
        user_yes: args.user_yes,
        user_no: args.user_no,
        collateral_mint: args.collateral_mint,
        token_program: args.token_program,
        collateral_token_program: args.collateral_token_program,
    };
    pm_amm::cpi::buy_outcome_tokens(
        CpiContext::new(args.pm_amm_program, cpi_accounts),
        collateral_amount,
    )?;
    tracked_user_account.reload()?;
    Ok(tracked_user_account.amount.saturating_sub(before))
}

/// Execute `pm_amm::swap` via CPI and return net output received on `output_account`.
pub fn swap_and_track<'info>(
    args: SwapArgs<'info>,
    amount_in: u64,
    min_amount_out: u64,
    is_yes_to_no: bool,
    output_account: &mut Account<'info, TokenAccount>,
) -> Result<u64> {
    let before = output_account.amount;
    let cpi_accounts = pm_amm::cpi::accounts::Swap {
        user: args.user,
        market: args.market,
        pool: args.pool,
        yes_reserve: args.yes_reserve,
        no_reserve: args.no_reserve,
        user_yes: args.user_yes,
        user_no: args.user_no,
        yes_mint: args.yes_mint,
        no_mint: args.no_mint,
        collateral_reserve: args.collateral_reserve,
        token_program: args.token_program,
    };
    pm_amm::cpi::swap(
        CpiContext::new(args.pm_amm_program, cpi_accounts),
        amount_in,
        min_amount_out,
        is_yes_to_no,
    )?;
    output_account.reload()?;
    Ok(output_account.amount.saturating_sub(before))
}

/// Execute `pm_amm::redeem` via CPI.
pub fn redeem_market<'info>(args: RedeemArgs<'info>) -> Result<()> {
    let cpi_accounts = pm_amm::cpi::accounts::Redeem {
        user: args.user,
        market: args.market,
        pool: args.pool,
        collateral_reserve: args.collateral_reserve,
        yes_reserve: args.yes_reserve,
        no_reserve: args.no_reserve,
        yes_mint: args.yes_mint,
        no_mint: args.no_mint,
        user_yes: args.user_yes,
        user_no: args.user_no,
        user_collateral: args.user_collateral,
        collateral_mint: args.collateral_mint,
        token_program: args.token_program,
        collateral_token_program: args.collateral_token_program,
    };
    pm_amm::cpi::redeem(CpiContext::new(args.pm_amm_program, cpi_accounts))
}

/// Select the active conditional collateral mint & user accounts for `condition_yes`.
pub fn select_branch<'a, 'info>(
    condition_yes: bool,
    a_yes_mint: &'a Account<'info, Mint>,
    a_no_mint: &'a Account<'info, Mint>,
    user_a_yes: &'a mut Account<'info, TokenAccount>,
    user_a_no: &'a mut Account<'info, TokenAccount>,
) -> (
    AccountInfo<'info>,
    &'a mut Account<'info, TokenAccount>,
    &'a mut Account<'info, TokenAccount>,
) {
    if condition_yes {
        (a_yes_mint.to_account_info(), user_a_yes, user_a_no)
    } else {
        (a_no_mint.to_account_info(), user_a_no, user_a_yes)
    }
}
