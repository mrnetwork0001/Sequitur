use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct SequiturRegistry {
    pub authority: Pubkey,
    pub pair_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct ConditionalPair {
    pub pair_id: u64,
    pub authority: Pubkey,
    pub collateral_mint: Pubkey,
    pub market_a: Pubkey,
    pub market_b_given_a: Pubkey,
    pub market_b_given_not_a: Pubkey,
    /// Optional standalone Market B (collateral = USDC) for Bayes arbitrage detection.
    pub market_b_unconditional: Pubkey,
    pub total_protected_volume: u64,
    pub total_parlay_volume: u64,
    pub trade_count: u64,
    #[max_len(96)]
    pub event_a_title: String,
    #[max_len(96)]
    pub event_b_title: String,
    #[max_len(24)]
    pub category: String,
    pub bump: u8,
}

#[event]
pub struct PairCreated {
    pub pair_id: u64,
    pub pair: Pubkey,
    pub market_a: Pubkey,
    pub market_b_given_a: Pubkey,
    pub market_b_given_not_a: Pubkey,
    pub market_b_unconditional: Pubkey,
    pub event_a_title: String,
    pub event_b_title: String,
}

#[event]
pub struct ConditionalTradeExecuted {
    pub pair_id: u64,
    pub trader: Pubkey,
    /// 0 = protected IF -> THEN (auto-refund), 1 = correlated parlay (A AND B)
    pub mode: u8,
    pub condition_yes: bool,
    pub target_b_yes: bool,
    pub amount_usdc: u64,
    pub refund_tokens_kept: u64,
    pub conditional_shares_out: u64,
}

#[event]
pub struct ConditionalWinRedeemed {
    pub pair_id: u64,
    pub trader: Pubkey,
    pub condition_yes: bool,
    pub usdc_payout: u64,
}
