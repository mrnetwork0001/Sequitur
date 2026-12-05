pub const REGISTRY_SEED: &[u8] = b"sequitur_registry";
pub const PAIR_SEED: &[u8] = b"pair";
pub const C_YES_SEED: &[u8] = b"c_yes";
pub const C_NO_SEED: &[u8] = b"c_no";
pub const VAULT_SEED: &[u8] = b"vault";

pub const MAX_TITLE_LEN: usize = 96;
pub const MAX_CATEGORY_LEN: usize = 24;

/// `Market.winning_side` values in the PREDICT pm-AMM.
pub const SIDE_UNRESOLVED: u8 = 0;
pub const SIDE_YES: u8 = 1;
pub const SIDE_NO: u8 = 2;
