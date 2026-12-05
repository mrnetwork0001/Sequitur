use anchor_lang::prelude::*;
use anchor_spl::token::{self, Burn, Mint, MintTo, Token, TokenAccount, TransferChecked};

use crate::constants::{PAIR_SEED, SIDE_UNRESOLVED};
use crate::errors::SequiturError;
use crate::pm_amm::accounts::Market;
use crate::state::{ConditionalPair, Merged, Redeemed, Split};

/// Accounts shared by split / merge: the pair, its escrow and the user's three
/// token accounts (collateral, cA_YES, cA_NO).
#[derive(Accounts)]
pub struct Escrow<'info> {
    pub user: Signer<'info>,

    #[account(mut)]
    pub pair: Box<Account<'info, ConditionalPair>>,

    #[account(address = pair.market_a)]
    pub market_a: Box<Account<'info, Market>>,

    #[account(address = pair.collateral_mint)]
    pub collateral_mint: Box<Account<'info, Mint>>,

    #[account(mut, address = pair.vault)]
    pub vault: Box<Account<'info, TokenAccount>>,

    #[account(mut, address = pair.c_yes_mint)]
    pub c_yes_mint: Box<Account<'info, Mint>>,

    #[account(mut, address = pair.c_no_mint)]
    pub c_no_mint: Box<Account<'info, Mint>>,

    #[account(mut, token::mint = pair.collateral_mint, token::authority = user)]
    pub user_collateral: Box<Account<'info, TokenAccount>>,

    #[account(mut, token::mint = pair.c_yes_mint, token::authority = user)]
    pub user_c_yes: Box<Account<'info, TokenAccount>>,

    #[account(mut, token::mint = pair.c_no_mint, token::authority = user)]
    pub user_c_no: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

fn pair_signer_seeds(pair: &ConditionalPair) -> [Vec<u8>; 3] {
    [
        PAIR_SEED.to_vec(),
        pair.pair_id.to_le_bytes().to_vec(),
        vec![pair.bump],
    ]
}

/// Lock `amount` collateral and mint `amount` cA_YES + `amount` cA_NO.
/// Only while Market A is unresolved.
pub fn split(ctx: Context<Escrow>, amount: u64) -> Result<()> {
    require!(amount > 0, SequiturError::ZeroAmount);
    require!(
        !ctx.accounts.market_a.resolved,
        SequiturError::ConditionAlreadyResolved
    );
    let a = &ctx.accounts;

    token::transfer_checked(
        CpiContext::new(
            a.token_program.to_account_info(),
            TransferChecked {
                from: a.user_collateral.to_account_info(),
                mint: a.collateral_mint.to_account_info(),
                to: a.vault.to_account_info(),
                authority: a.user.to_account_info(),
            },
        ),
        amount,
        a.collateral_mint.decimals,
    )?;

    let seeds = pair_signer_seeds(&a.pair);
    let seed_refs: [&[u8]; 3] = [&seeds[0], &seeds[1], &seeds[2]];
    let signer = &[&seed_refs[..]];
    for (mint, to) in [(&a.c_yes_mint, &a.user_c_yes), (&a.c_no_mint, &a.user_c_no)] {
        token::mint_to(
            CpiContext::new_with_signer(
                a.token_program.to_account_info(),
                MintTo {
                    mint: mint.to_account_info(),
                    to: to.to_account_info(),
                    authority: a.pair.to_account_info(),
                },
                signer,
            ),
            amount,
        )?;
    }

    let pair = &mut ctx.accounts.pair;
    pair.total_split = pair
        .total_split
        .checked_add(amount)
        .ok_or(SequiturError::MathOverflow)?;
    emit!(Split {
        pair_id: pair.pair_id,
        user: ctx.accounts.user.key(),
        amount,
    });
    Ok(())
}

/// Burn `amount` cA_YES + `amount` cA_NO and release `amount` collateral.
/// Always allowed: one of each is worth exactly one unit of collateral in
/// every outcome.
pub fn merge(ctx: Context<Escrow>, amount: u64) -> Result<()> {
    require!(amount > 0, SequiturError::ZeroAmount);
    let a = &ctx.accounts;
    require!(a.vault.amount >= amount, SequiturError::InsufficientVault);

    for (mint, from) in [(&a.c_yes_mint, &a.user_c_yes), (&a.c_no_mint, &a.user_c_no)] {
        token::burn(
            CpiContext::new(
                a.token_program.to_account_info(),
                Burn {
                    mint: mint.to_account_info(),
                    from: from.to_account_info(),
                    authority: a.user.to_account_info(),
                },
            ),
            amount,
        )?;
    }
    release_collateral(a, amount)?;

    emit!(Merged {
        pair_id: a.pair.pair_id,
        user: a.user.key(),
        amount,
    });
    Ok(())
}

fn release_collateral(a: &Escrow, amount: u64) -> Result<()> {
    let seeds = pair_signer_seeds(&a.pair);
    let seed_refs: [&[u8]; 3] = [&seeds[0], &seeds[1], &seeds[2]];
    token::transfer_checked(
        CpiContext::new_with_signer(
            a.token_program.to_account_info(),
            TransferChecked {
                from: a.vault.to_account_info(),
                mint: a.collateral_mint.to_account_info(),
                to: a.user_collateral.to_account_info(),
                authority: a.pair.to_account_info(),
            },
            &[&seed_refs[..]],
        ),
        amount,
        a.collateral_mint.decimals,
    )
}

#[derive(Accounts)]
pub struct Redeem<'info> {
    pub user: Signer<'info>,

    pub pair: Box<Account<'info, ConditionalPair>>,

    #[account(address = pair.market_a)]
    pub market_a: Box<Account<'info, Market>>,

    #[account(address = pair.collateral_mint)]
    pub collateral_mint: Box<Account<'info, Mint>>,

    #[account(mut, address = pair.vault)]
    pub vault: Box<Account<'info, TokenAccount>>,

    /// The winning conditional mint (cA_YES if A = YES, cA_NO if A = NO).
    #[account(mut)]
    pub winning_mint: Box<Account<'info, Mint>>,

    #[account(mut, token::mint = winning_mint, token::authority = user)]
    pub user_winning: Box<Account<'info, TokenAccount>>,

    #[account(mut, token::mint = pair.collateral_mint, token::authority = user)]
    pub user_collateral: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

/// After Market A resolves, burn `amount` of the winning conditional token and
/// pay out `amount` collateral. This is the 1:1 refund when A = NO for anyone
/// who bet "IF A = YES", and the final leg of every winning claim.
pub fn redeem(ctx: Context<Redeem>, amount: u64) -> Result<()> {
    require!(amount > 0, SequiturError::ZeroAmount);
    let a = &ctx.accounts;
    let market_a = &a.market_a;
    require!(
        market_a.resolved && market_a.winning_side != SIDE_UNRESOLVED,
        SequiturError::ConditionNotResolved
    );
    let winning = a
        .pair
        .winning_mint(market_a.winning_side)
        .ok_or(SequiturError::InvalidWinningSide)?;
    require_keys_eq!(
        a.winning_mint.key(),
        winning,
        SequiturError::NotWinningToken
    );
    require!(a.vault.amount >= amount, SequiturError::InsufficientVault);

    token::burn(
        CpiContext::new(
            a.token_program.to_account_info(),
            Burn {
                mint: a.winning_mint.to_account_info(),
                from: a.user_winning.to_account_info(),
                authority: a.user.to_account_info(),
            },
        ),
        amount,
    )?;

    let seeds = pair_signer_seeds(&a.pair);
    let seed_refs: [&[u8]; 3] = [&seeds[0], &seeds[1], &seeds[2]];
    token::transfer_checked(
        CpiContext::new_with_signer(
            a.token_program.to_account_info(),
            TransferChecked {
                from: a.vault.to_account_info(),
                mint: a.collateral_mint.to_account_info(),
                to: a.user_collateral.to_account_info(),
                authority: a.pair.to_account_info(),
            },
            &[&seed_refs[..]],
        ),
        amount,
        a.collateral_mint.decimals,
    )?;

    emit!(Redeemed {
        pair_id: a.pair.pair_id,
        user: a.user.key(),
        winning_side: market_a.winning_side,
        amount,
    });
    Ok(())
}
