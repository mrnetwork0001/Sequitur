use anchor_lang::prelude::*;

#[error_code]
pub enum SequiturError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Zero trade amount not allowed")]
    ZeroAmount,
    #[msg("Title or category exceeds maximum length")]
    StringTooLong,
    #[msg("Conditional markets must be distinct")]
    DuplicateMarkets,
    #[msg("Market B|A collateral must equal Market A YES mint")]
    InvalidBranchACollateral,
    #[msg("Market B|not-A collateral must equal Market A NO mint")]
    InvalidBranchNotACollateral,
    #[msg("Unconditional Market B collateral must equal Market A collateral")]
    InvalidUnconditionalCollateral,
    #[msg("Provided conditional market does not match chosen branch")]
    BranchMarketMismatch,
    #[msg("Condition market A has already resolved")]
    ConditionAlreadyResolved,
    #[msg("Swap produced zero output")]
    ZeroOutput,
    #[msg("Unauthorized authority")]
    Unauthorized,
    #[msg("Output below the trader's minimum (slippage)")]
    SlippageExceeded,
}
