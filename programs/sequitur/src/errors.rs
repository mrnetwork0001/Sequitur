use anchor_lang::prelude::*;

#[error_code]
pub enum SequiturError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Amount must be greater than zero")]
    ZeroAmount,
    #[msg("Title or category exceeds maximum length")]
    StringTooLong,
    #[msg("Condition market collateral must match the pair collateral mint")]
    CollateralMismatch,
    #[msg("Conditional markets must be distinct")]
    DuplicateMarkets,
    #[msg("Market B|A must be collateralized by the pair's cA_YES token")]
    InvalidBranchACollateral,
    #[msg("Market B|not-A must be collateralized by the pair's cA_NO token")]
    InvalidBranchNotACollateral,
    #[msg("Standalone Market B must be collateralized by the pair collateral mint")]
    InvalidUnconditionalCollateral,
    #[msg("Condition market A has already resolved")]
    ConditionAlreadyResolved,
    #[msg("Condition market A has not resolved yet")]
    ConditionNotResolved,
    #[msg("Condition market A resolved to an unknown side")]
    InvalidWinningSide,
    #[msg("Token is not the winning conditional token")]
    NotWinningToken,
    #[msg("Markets for this pair are already linked")]
    AlreadyLinked,
    #[msg("Only the pair creator can do this")]
    NotCreator,
    #[msg("Only the registry admin can do this")]
    NotAdmin,
    #[msg("Escrow vault holds less than the amount owed")]
    InsufficientVault,
    #[msg("Branch markets must be created by the pair creator")]
    BranchAuthorityMismatch,
}
