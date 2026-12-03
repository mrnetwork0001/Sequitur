use anchor_lang::prelude::*;

#[error_code]
pub enum PmAmmError {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Input out of valid range")]
    InvalidInput,
    #[msg("Unauthorized: caller is not the market authority")]
    Unauthorized,
    #[msg("Market has already expired")]
    MarketExpired,
    #[msg("Withdrawal would leave pool under-collateralized")]
    InsufficientCollateral,
    #[msg("Unsupported token extension (e.g. TransferHook)")]
    UnsupportedTokenExtension,
    #[msg("Vault commit phase has ended")]
    VaultCommitPhaseEnded,
    #[msg("Vault commit phase is still active")]
    VaultCommitPhaseActive,
    #[msg("Vault cannot be launched (no commitments on one side or below minimum)")]
    VaultNotLaunchable,
    #[msg("Vault already launched")]
    VaultAlreadyLaunched,
    #[msg("Vault is not in refundable state")]
    VaultNotRefundable,
    #[msg("Commit amount below minimum")]
    CommitBelowMinimum,
    #[msg("Already claimed or refunded")]
    AlreadyProcessed,
    #[msg("LP tokens locked until market resolution")]
    LpLockedUntilResolution,
    #[msg("Newton-Raphson did not converge")]
    NewtonDidNotConverge,
    #[msg("Invariant violation after swap")]
    InvariantViolation,
    #[msg("Market already resolved")]
    MarketAlreadyResolved,
    #[msg("Market not yet resolved")]
    MarketNotResolved,
    #[msg("Market not yet expired")]
    MarketNotExpired,
    #[msg("Swap amount too small")]
    SwapAmountTooSmall,
    #[msg("Insufficient output amount (slippage)")]
    SlippageExceeded,
    #[msg("Insufficient liquidity")]
    InsufficientLiquidity,
    #[msg("Invalid fee configuration")]
    InvalidFee,
    #[msg("Pool already initialized")]
    PoolAlreadyInitialized,
    #[msg("Zero amount not allowed")]
    ZeroAmount,
    #[msg("Invalid resolution time")]
    InvalidResolutionTime,
}
