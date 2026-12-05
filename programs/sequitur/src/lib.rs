//! Sequitur: conditional "IF A -> THEN B" markets on the PREDICT pm-AMM.
//!
//! Sequitur is a minimal escrow. For each pair it locks collateral (USDC) and
//! mints 1 cA_YES + 1 cA_NO per unit. PREDICT prices everything: Market A in
//! USDC, Market B|A in cA_YES, Market B|not-A in cA_NO. When Market A resolves,
//! the winning conditional token redeems 1:1 for collateral, so a trader who
//! bets "IF A = YES THEN B" keeps cA_NO as an exact 100% refund if A = NO.
//!
//! Trades are composed client-side in one transaction:
//! `sequitur::split` followed by `pm_amm::swap` on the branch market.
use anchor_lang::prelude::*;

declare_program!(pm_amm);

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp");

#[program]
pub mod sequitur {
    use super::*;

    /// Create the global pair registry. The signer becomes the curation admin.
    pub fn initialize_registry(ctx: Context<InitializeRegistry>) -> Result<()> {
        instructions::initialize_registry(ctx)
    }

    /// Admin-only: feature or unfeature a pair in the app. Never touches funds.
    pub fn set_featured(ctx: Context<SetFeatured>, featured: bool) -> Result<()> {
        instructions::set_featured(ctx, featured)
    }

    /// Open a conditional escrow (cA_YES / cA_NO mints + collateral vault) on an
    /// open PREDICT Market A.
    pub fn create_pair(
        ctx: Context<CreatePair>,
        event_a_title: String,
        event_b_title: String,
        category: String,
    ) -> Result<()> {
        instructions::create_pair(ctx, event_a_title, event_b_title, category)
    }

    /// Record the PREDICT markets for B|A (cA_YES collateral), B|not-A (cA_NO)
    /// and the optional standalone B (USDC).
    pub fn link_markets(ctx: Context<LinkMarkets>) -> Result<()> {
        instructions::link_markets(ctx)
    }

    /// Lock collateral, mint the same amount of cA_YES and cA_NO.
    pub fn split(ctx: Context<Escrow>, amount: u64) -> Result<()> {
        instructions::split(ctx, amount)
    }

    /// Burn matched cA_YES + cA_NO, release the same amount of collateral.
    pub fn merge(ctx: Context<Escrow>, amount: u64) -> Result<()> {
        instructions::merge(ctx, amount)
    }

    /// After Market A resolves, redeem the winning conditional token 1:1.
    pub fn redeem(ctx: Context<Redeem>, amount: u64) -> Result<()> {
        instructions::redeem(ctx, amount)
    }
}
