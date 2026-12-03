use anchor_lang::prelude::*;

pub mod constants;
pub mod cpi_helpers;
pub mod errors;
pub mod instructions;
pub mod math;
pub mod state;

use instructions::*;

declare_id!("7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp");

#[program]
pub mod sequitur {
    use super::*;

    /// Initialize the global Sequitur pair registry.
    pub fn initialize_registry(ctx: Context<InitializeRegistry>) -> Result<()> {
        instructions::initialize_registry::handler(ctx)
    }

    /// Link Event A, B|A=YES, B|A=NO (and optional standalone B) pm-AMM markets into a Causal Pair.
    pub fn create_conditional_pair(
        ctx: Context<CreateConditionalPair>,
        event_a_title: String,
        event_b_title: String,
        category: String,
    ) -> Result<()> {
        instructions::create_conditional_pair::handler(ctx, event_a_title, event_b_title, category)
    }

    /// Protected IF A -> THEN B bet: splits USDC into A_YES + A_NO, keeps the refund leg,
    /// and deploys the active conditional leg into Market B|condition in one atomic tx.
    pub fn trade_if_then(
        ctx: Context<TradeIfThen>,
        amount_usdc: u64,
        condition_yes: bool,
        target_b_yes: bool,
        min_b_out: u64,
    ) -> Result<()> {
        instructions::trade_if_then::handler(ctx, amount_usdc, condition_yes, target_b_yes, min_b_out)
    }

    /// Correlated Parlay (A AND B) priced at P(A)*P(B|A): converts both A legs into the chosen A branch
    /// and deploys 100% into Market B|condition in one atomic tx.
    pub fn trade_parlay(
        ctx: Context<TradeParlay>,
        amount_usdc: u64,
        condition_yes: bool,
        target_b_yes: bool,
        min_a_out: u64,
        min_b_out: u64,
    ) -> Result<()> {
        instructions::trade_parlay::handler(
            ctx,
            amount_usdc,
            condition_yes,
            target_b_yes,
            min_a_out,
            min_b_out,
        )
    }

    /// One-click redemption across both resolved Market B|condition and Market A directly into USDC.
    pub fn redeem_conditional_win(
        ctx: Context<RedeemConditionalWin>,
        condition_yes: bool,
    ) -> Result<()> {
        instructions::redeem_conditional_win::handler(ctx, condition_yes)
    }
}
