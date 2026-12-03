use crate::errors::SequiturError;
use anchor_lang::prelude::*;

/// Causal lift in basis points: P(B | A) - P(B | not-A), signed [-10_000, +10_000].
pub fn compute_causal_lift_bps(p_b_given_a_bps: u16, p_b_given_not_a_bps: u16) -> i32 {
    (p_b_given_a_bps as i32) - (p_b_given_not_a_bps as i32)
}

/// Law of total probability: P(B) = P(A)*P(B|A) + (1 - P(A))*P(B|not-A), in bps.
pub fn compute_implied_prob_b_bps(
    p_a_bps: u16,
    p_b_given_a_bps: u16,
    p_b_given_not_a_bps: u16,
) -> Result<u16> {
    let pa = p_a_bps as u64;
    let not_pa = 10_000u64
        .checked_sub(pa)
        .ok_or(SequiturError::MathOverflow)?;
    let num = pa
        .checked_mul(p_b_given_a_bps as u64)
        .and_then(|v| v.checked_add(not_pa * (p_b_given_not_a_bps as u64)))
        .ok_or(SequiturError::MathOverflow)?;
    Ok((num / 10_000) as u16)
}

/// Joint correlated parlay probability: P(A and B) = P(A) * P(B | A), in bps.
pub fn compute_joint_parlay_bps(p_a_bps: u16, p_b_given_a_bps: u16) -> Result<u16> {
    let num = (p_a_bps as u64)
        .checked_mul(p_b_given_a_bps as u64)
        .ok_or(SequiturError::MathOverflow)?;
    Ok((num / 10_000) as u16)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_causal_lift() {
        assert_eq!(compute_causal_lift_bps(7200, 3800), 3400);
        assert_eq!(compute_causal_lift_bps(2500, 6100), -3600);
    }

    #[test]
    fn test_total_probability() {
        // P(A)=60%, P(B|A)=80%, P(B|!A)=30% => 0.6*0.8 + 0.4*0.3 = 0.48 + 0.12 = 60%
        let implied = compute_implied_prob_b_bps(6000, 8000, 3000).unwrap();
        assert_eq!(implied, 6000);
    }

    #[test]
    fn test_joint_parlay() {
        // P(A)=60%, P(B|A)=50% => 30%
        let joint = compute_joint_parlay_bps(6000, 5000).unwrap();
        assert_eq!(joint, 3000);
    }
}
