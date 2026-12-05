use anchor_lang::prelude::*;

use crate::constants::{SIDE_NO, SIDE_YES};

#[account]
#[derive(InitSpace)]
pub struct SequiturRegistry {
    /// Curates which pairs the app features by default. Has no power over funds.
    pub admin: Pubkey,
    pub pair_count: u64,
    pub bump: u8,
}

/// A conditional pair: an escrow that turns 1 collateral (USDC) into
/// 1 cA_YES + 1 cA_NO, settled by the outcome of PREDICT Market A.
///
/// Invariant: before A resolves, vault balance == cA_YES supply == cA_NO supply.
/// After A resolves, vault balance == supply of the winning token.
#[account]
#[derive(InitSpace)]
pub struct ConditionalPair {
    pub pair_id: u64,
    pub creator: Pubkey,
    pub collateral_mint: Pubkey,
    /// PREDICT market for the condition A (collateral = `collateral_mint`).
    pub market_a: Pubkey,
    pub c_yes_mint: Pubkey,
    pub c_no_mint: Pubkey,
    pub vault: Pubkey,
    /// PREDICT market for B, collateralized by cA_YES (lives only in the A=YES world).
    pub market_b_given_a: Pubkey,
    /// PREDICT market for B, collateralized by cA_NO (lives only in the A=NO world).
    pub market_b_given_not_a: Pubkey,
    /// Optional standalone PREDICT market for B (collateral = `collateral_mint`).
    pub market_b: Pubkey,
    pub linked: bool,
    pub featured: bool,
    /// Cumulative collateral ever split into conditional tokens.
    pub total_split: u64,
    #[max_len(96)]
    pub event_a_title: String,
    #[max_len(96)]
    pub event_b_title: String,
    #[max_len(24)]
    pub category: String,
    pub bump: u8,
}

impl ConditionalPair {
    /// Mint of the conditional token that pays out for a given A outcome.
    pub fn winning_mint(&self, winning_side: u8) -> Option<Pubkey> {
        match winning_side {
            SIDE_YES => Some(self.c_yes_mint),
            SIDE_NO => Some(self.c_no_mint),
            _ => None,
        }
    }
}

#[event]
pub struct PairCreated {
    pub pair_id: u64,
    pub pair: Pubkey,
    pub creator: Pubkey,
    pub market_a: Pubkey,
    pub c_yes_mint: Pubkey,
    pub c_no_mint: Pubkey,
}

#[event]
pub struct MarketsLinked {
    pub pair_id: u64,
    pub market_b_given_a: Pubkey,
    pub market_b_given_not_a: Pubkey,
    pub market_b: Pubkey,
}

#[event]
pub struct Split {
    pub pair_id: u64,
    pub user: Pubkey,
    pub amount: u64,
}

#[event]
pub struct Merged {
    pub pair_id: u64,
    pub user: Pubkey,
    pub amount: u64,
}

#[event]
pub struct Redeemed {
    pub pair_id: u64,
    pub user: Pubkey,
    pub winning_side: u8,
    pub amount: u64,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pair() -> ConditionalPair {
        ConditionalPair {
            pair_id: 1,
            creator: Pubkey::new_unique(),
            collateral_mint: Pubkey::new_unique(),
            market_a: Pubkey::new_unique(),
            c_yes_mint: Pubkey::new_unique(),
            c_no_mint: Pubkey::new_unique(),
            vault: Pubkey::new_unique(),
            market_b_given_a: Pubkey::default(),
            market_b_given_not_a: Pubkey::default(),
            market_b: Pubkey::default(),
            linked: false,
            featured: false,
            total_split: 0,
            event_a_title: String::new(),
            event_b_title: String::new(),
            category: String::new(),
            bump: 255,
        }
    }

    #[test]
    fn winning_mint_follows_market_a_outcome() {
        let p = pair();
        assert_eq!(p.winning_mint(SIDE_YES), Some(p.c_yes_mint));
        assert_eq!(p.winning_mint(SIDE_NO), Some(p.c_no_mint));
    }

    #[test]
    fn unresolved_or_unknown_side_has_no_winner() {
        let p = pair();
        assert_eq!(p.winning_mint(0), None);
        assert_eq!(p.winning_mint(3), None);
    }
}
