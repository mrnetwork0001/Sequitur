use crate::constants::{HALF_SCALE, SCALE};
use crate::errors::PmAmmError;
use anchor_lang::prelude::*;

/// Multiply two scaled values: (a * b) / SCALE
/// Uses u128 which can hold up to ~3.4e38, so a*b can be up to SCALE^2 = 10^24 safely.
pub fn mul(a: u128, b: u128) -> Result<u128> {
    // For values that might overflow u128 when multiplied,
    // split into high and low parts
    let result = (a as u128)
        .checked_mul(b as u128)
        .map(|v| v / SCALE)
        .ok_or_else(|| error!(PmAmmError::MathOverflow))?;
    Ok(result)
}

/// Divide two scaled values: (a * SCALE) / b
pub fn div(a: u128, b: u128) -> Result<u128> {
    if b == 0 {
        return err!(PmAmmError::MathOverflow);
    }
    a.checked_mul(SCALE)
        .map(|v| v / b)
        .ok_or_else(|| error!(PmAmmError::MathOverflow))
}

/// Signed multiply: (a * b) / SCALE
pub fn mul_signed(a: i128, b: i128) -> Result<i128> {
    let result = a.checked_mul(b).ok_or(PmAmmError::MathOverflow)?;
    Ok(result / SCALE as i128)
}

/// Signed divide: (a * SCALE) / b
pub fn div_signed(a: i128, b: i128) -> Result<i128> {
    if b == 0 {
        return err!(PmAmmError::MathOverflow);
    }
    let numerator = a.checked_mul(SCALE as i128).ok_or(PmAmmError::MathOverflow)?;
    Ok(numerator / b)
}

/// Integer square root of a scaled value, returning a scaled result.
/// sqrt(a_scaled) = isqrt(a_scaled * SCALE)
pub fn sqrt(a: u128) -> Result<u128> {
    if a == 0 {
        return Ok(0);
    }
    let val = a.checked_mul(SCALE).ok_or(PmAmmError::MathOverflow)?;
    Ok(isqrt(val))
}

/// Integer square root via Newton's method.
fn isqrt(n: u128) -> u128 {
    if n == 0 {
        return 0;
    }
    let mut x = n;
    let mut y = (x + 1) / 2;
    while y < x {
        x = y;
        y = (x + n / x) / 2;
    }
    x
}

/// Convert a u64 token amount to scaled u128
pub fn to_scaled(amount: u64) -> u128 {
    (amount as u128) * SCALE
}

/// Convert a scaled u128 back to u64 token amount (truncating)
pub fn from_scaled(scaled: u128) -> u64 {
    (scaled / SCALE) as u64
}

/// Compute (a * b) / c with overflow check on the intermediate product.
/// Used for safe proportional scaling in LP math.
pub fn mul_div(a: u128, b: u128, c: u128) -> Result<u128> {
    if c == 0 {
        return err!(PmAmmError::MathOverflow);
    }
    a.checked_mul(b)
        .map(|v| v / c)
        .ok_or_else(|| error!(PmAmmError::MathOverflow))
}

/// Absolute value of i128
pub fn abs(x: i128) -> u128 {
    if x >= 0 {
        x as u128
    } else {
        (-x) as u128
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mul() {
        // 1.5 * 2.0 = 3.0
        let a = 1_500_000_000_000u128;
        let b = 2_000_000_000_000u128;
        assert_eq!(mul(a, b).unwrap(), 3_000_000_000_000u128);
    }

    #[test]
    fn test_div() {
        // 3.0 / 2.0 = 1.5
        let a = 3_000_000_000_000u128;
        let b = 2_000_000_000_000u128;
        assert_eq!(div(a, b).unwrap(), 1_500_000_000_000u128);
    }

    #[test]
    fn test_sqrt() {
        // sqrt(4.0) = 2.0
        let a = 4 * SCALE;
        let result = sqrt(a).unwrap();
        let expected = 2 * SCALE;
        let diff = if result > expected {
            result - expected
        } else {
            expected - result
        };
        assert!(diff < 2, "sqrt(4) should be ~2, got {}", result);
    }

    #[test]
    fn test_sqrt_fractional() {
        // sqrt(0.25) = 0.5
        let a = SCALE / 4;
        let result = sqrt(a).unwrap();
        let expected = SCALE / 2;
        let diff = if result > expected {
            result - expected
        } else {
            expected - result
        };
        assert!(diff < 1000, "sqrt(0.25) should be ~0.5, got {}", result);
    }
}
