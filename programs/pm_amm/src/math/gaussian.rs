use crate::constants::*;
use crate::errors::PmAmmError;
use crate::math::fixed_point;
use anchor_lang::prelude::*;

/// Standard normal PDF: ϕ(x) = (1/√(2π)) * exp(-x²/2)
/// Input x is signed, scaled by SCALE. Output is unsigned, scaled by SCALE.
pub fn pdf(x: i128) -> Result<u128> {
    if x.abs() > MAX_ABS_INPUT {
        return Ok(0);
    }
    let exp_val = exp_neg_half_x2(x)?;
    fixed_point::mul(INV_SQRT_2PI, exp_val)
}

/// Standard normal CDF: Φ(x)
/// Uses Abramowitz & Stegun approximation 26.2.17 (error < 7.5×10⁻⁸)
/// Input x is signed, scaled by SCALE. Output is in [0, SCALE].
pub fn cdf(x: i128) -> Result<u128> {
    if x < -(MAX_ABS_INPUT) {
        return Ok(0);
    }
    if x > MAX_ABS_INPUT {
        return Ok(SCALE);
    }

    let is_negative = x < 0;
    let abs_x = if is_negative { -x } else { x } as u128;

    // Abramowitz & Stegun constants (scaled by SCALE)
    let p: u128 = 231_641_900_000; // 0.2316419
    let b1: i128 = 319_381_530_000; // 0.319381530
    let b2: i128 = -356_563_782_000; // -0.356563782
    let b3: i128 = 1_781_477_937_000; // 1.781477937
    let b4: i128 = -1_821_255_978_000; // -1.821255978
    let b5: i128 = 1_330_274_429_000; // 1.330274429

    // t = 1 / (1 + p * |x|)
    let px = fixed_point::mul(p, abs_x)?;
    let denom = SCALE + px;
    let t = fixed_point::div(SCALE, denom)?;
    let t_i = t as i128;

    // Horner's method: poly = t*(b1 + t*(b2 + t*(b3 + t*(b4 + t*b5))))
    let inner = b4 + fixed_point::mul_signed(b5, t_i)?;
    let inner = b3 + fixed_point::mul_signed(inner, t_i)?;
    let inner = b2 + fixed_point::mul_signed(inner, t_i)?;
    let inner = b1 + fixed_point::mul_signed(inner, t_i)?;
    let poly = fixed_point::mul_signed(inner, t_i)?;

    let phi_x = pdf(abs_x as i128)?;
    let tail = fixed_point::mul_signed(phi_x as i128, poly)?;

    // Clamp tail to valid range
    let tail_u = if tail < 0 { 0u128 } else { tail as u128 };
    let tail_u = tail_u.min(SCALE);

    if is_negative {
        Ok(tail_u)
    } else {
        Ok(SCALE.saturating_sub(tail_u))
    }
}

/// Inverse CDF: Φ⁻¹(p) using rational approximation.
/// Input p is in (0, SCALE). Output is signed, scaled by SCALE.
pub fn inv_cdf(p: u128) -> Result<i128> {
    if p == 0 || p >= SCALE {
        return err!(PmAmmError::InvalidInput);
    }

    let half = SCALE / 2;

    // Use symmetry: if p > 0.5, compute inv_cdf(1-p) and negate
    let (pp, negate) = if p > half {
        (SCALE - p, true)
    } else {
        (p, false)
    };

    // pp is now in (0, 0.5]
    // Use the tail approximation based on sqrt(-2 * ln(pp))
    let result = if pp == half {
        0i128
    } else {
        let ln_val = ln_approx(pp)?;
        // -2 * ln(pp) — since pp < 0.5, ln(pp) < 0, so this is positive
        // ln_val is scaled by SCALE, so -2*ln_val is also scaled by SCALE
        let neg_2_ln = -2i128 * ln_val;
        // neg_2_ln is scaled by SCALE (e.g., for p=0.1: ≈ 4.605 * SCALE)

        if neg_2_ln <= 0 {
            0i128
        } else {
            // sqrt expects a scaled input, neg_2_ln is already scaled
            let s = fixed_point::sqrt(neg_2_ln as u128)?;
            let s_i = s as i128;

            // Rational approximation (Abramowitz & Stegun 26.2.23)
            // Result = s - (c0 + c1*s + c2*s^2) / (1 + d1*s + d2*s^2 + d3*s^3)
            let c0: i128 = 2_515_517_000_000;
            let c1: i128 = 802_853_000_000;
            let c2: i128 = 10_328_000_000;

            let d1: i128 = 1_432_788_000_000;
            let d2: i128 = 189_269_000_000;
            let d3: i128 = 1_308_000_000;

            let s2 = fixed_point::mul_signed(s_i, s_i)?;
            let s3 = fixed_point::mul_signed(s2, s_i)?;

            let num = c0 + fixed_point::mul_signed(c1, s_i)?
                + fixed_point::mul_signed(c2, s2)?;
            let den = SCALE_I128 + fixed_point::mul_signed(d1, s_i)?
                + fixed_point::mul_signed(d2, s2)?
                + fixed_point::mul_signed(d3, s3)?;

            let correction = fixed_point::div_signed(num, den)?;
            // A&S 26.2.23: x = t - correction, where t = sqrt(-2*ln(p))
            // This gives a positive value. Since pp <= 0.5, Φ⁻¹(pp) < 0,
            // so we negate.
            -(s_i - correction)
        }
    };

    if negate {
        Ok(-result)
    } else {
        Ok(result)
    }
}

/// Approximate exp(-x²/2) for |x| scaled by SCALE.
fn exp_neg_half_x2(x: i128) -> Result<u128> {
    let abs_x = fixed_point::abs(x);

    if abs_x > 8 * SCALE {
        return Ok(0);
    }

    // Compute x^2 / 2
    let x2 = fixed_point::mul(abs_x, abs_x)?;
    let half_x2 = x2 / 2;

    exp_neg(half_x2)
}

/// Compute exp(-z) where z is a non-negative scaled value.
/// Uses range reduction + Taylor series.
fn exp_neg(z: u128) -> Result<u128> {
    if z == 0 {
        return Ok(SCALE);
    }
    if z > 40 * SCALE {
        return Ok(0);
    }

    // Range reduction: divide z by 2 until z < 1
    let mut reduced = z;
    let mut squarings = 0u32;
    while reduced > SCALE {
        reduced /= 2;
        squarings += 1;
    }

    // Taylor series for exp(-r) where 0 <= r <= 1 (scaled)
    let r = reduced;
    let r2 = fixed_point::mul(r, r)?;
    let r3 = fixed_point::mul(r2, r)?;
    let r4 = fixed_point::mul(r3, r)?;
    let r5 = fixed_point::mul(r4, r)?;
    let r6 = fixed_point::mul(r5, r)?;
    let r7 = fixed_point::mul(r6, r)?;

    let mut result: i128 = SCALE_I128;
    result -= r as i128;
    result += (r2 / 2) as i128;
    result -= (r3 / 6) as i128;
    result += (r4 / 24) as i128;
    result -= (r5 / 120) as i128;
    result += (r6 / 720) as i128;
    result -= (r7 / 5040) as i128;

    if result < 0 {
        result = 0;
    }
    let mut val = result as u128;

    // Repeated squaring: exp(-z) = exp(-z/2^n)^(2^n)
    for _ in 0..squarings {
        val = fixed_point::mul(val, val)?;
    }

    Ok(val)
}

/// Natural logarithm approximation: ln(x) where x is scaled by SCALE.
/// Returns signed result scaled by SCALE.
fn ln_approx(x: u128) -> Result<i128> {
    if x == 0 {
        return err!(PmAmmError::InvalidInput);
    }

    // Normalize x to [SCALE/2, SCALE) by multiplying/dividing by 2
    let mut normalized = x;
    let mut exponent: i128 = 0;

    while normalized < SCALE / 2 {
        normalized *= 2;
        exponent -= 1;
    }
    while normalized >= SCALE {
        normalized /= 2;
        exponent += 1;
    }

    // ln(normalized) using atanh series
    // ln(x) = 2 * atanh((x-1)/(x+1))
    let num = (normalized as i128) - SCALE_I128;
    let den = (normalized as i128) + SCALE_I128;
    let z = fixed_point::div_signed(num, den)?;
    let z_u = fixed_point::abs(z);

    let z2 = fixed_point::mul(z_u, z_u)?;
    let z3 = fixed_point::mul(z2, z_u)?;
    let z5 = fixed_point::mul(z3, z2)?;
    let z7 = fixed_point::mul(z5, z2)?;
    let z9 = fixed_point::mul(z7, z2)?;
    let z11 = fixed_point::mul(z9, z2)?;

    let mut atanh = z_u;
    atanh += z3 / 3;
    atanh += z5 / 5;
    atanh += z7 / 7;
    atanh += z9 / 9;
    atanh += z11 / 11;

    let sign = if z < 0 { -1i128 } else { 1i128 };
    let ln_normalized = sign * 2 * atanh as i128;

    // ln(x) = ln(normalized * 2^exponent) = ln(normalized) + exponent * ln(2)
    let ln2: i128 = 693_147_180_560; // ln(2) * SCALE
    let result = ln_normalized + exponent * ln2;

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn approx_eq(a: u128, b: u128, tolerance_bps: u128) -> bool {
        let diff = if a > b { a - b } else { b - a };
        let max_val = a.max(b);
        if max_val == 0 {
            return diff == 0;
        }
        diff * 10_000 / max_val < tolerance_bps
    }

    #[test]
    fn test_pdf_at_zero() {
        let result = pdf(0).unwrap();
        assert!(
            approx_eq(result, 398_942_280_401, 10),
            "pdf(0) = {}, expected ~398942280401",
            result
        );
    }

    #[test]
    fn test_pdf_at_one() {
        let result = pdf(SCALE_I128).unwrap();
        assert!(
            approx_eq(result, 241_970_724_519, 50),
            "pdf(1) = {}, expected ~241970724519",
            result
        );
    }

    #[test]
    fn test_pdf_symmetry() {
        let pos = pdf(SCALE_I128).unwrap();
        let neg = pdf(-SCALE_I128).unwrap();
        assert_eq!(pos, neg, "pdf(-1) should equal pdf(1)");
    }

    #[test]
    fn test_pdf_large_input() {
        let result = pdf(10 * SCALE_I128).unwrap();
        assert_eq!(result, 0, "pdf(10) should be ~0");
    }

    #[test]
    fn test_cdf_at_zero() {
        let result = cdf(0).unwrap();
        assert!(
            approx_eq(result, SCALE / 2, 5),
            "cdf(0) = {}, expected ~{}",
            result,
            SCALE / 2
        );
    }

    #[test]
    fn test_cdf_symmetry() {
        let cdf_pos = cdf(SCALE_I128).unwrap();
        let cdf_neg = cdf(-SCALE_I128).unwrap();
        let sum = cdf_pos + cdf_neg;
        assert!(
            approx_eq(sum, SCALE, 5),
            "cdf(1) + cdf(-1) = {}, expected ~{}",
            sum,
            SCALE
        );
    }

    #[test]
    fn test_cdf_known_values() {
        // Φ(1) ≈ 0.841345
        let result = cdf(SCALE_I128).unwrap();
        assert!(
            approx_eq(result, 841_345_000_000, 20),
            "cdf(1) = {}, expected ~841345000000",
            result
        );

        // Φ(2) ≈ 0.977250
        let result2 = cdf(2 * SCALE_I128).unwrap();
        assert!(
            approx_eq(result2, 977_250_000_000, 20),
            "cdf(2) = {}, expected ~977250000000",
            result2
        );
    }

    #[test]
    fn test_inv_cdf_at_half() {
        let result = inv_cdf(SCALE / 2).unwrap();
        assert!(
            result.unsigned_abs() < SCALE / 100,
            "inv_cdf(0.5) = {}, expected ~0",
            result
        );
    }

    #[test]
    fn test_inv_cdf_roundtrip() {
        for p_frac in &[10u128, 25, 50, 75, 90] {
            let p = *p_frac * SCALE / 100;
            let x = inv_cdf(p).unwrap();
            let p_back = cdf(x).unwrap();
            assert!(
                approx_eq(p_back, p, 100), // 1% tolerance
                "roundtrip failed for p={}%: inv_cdf={}, cdf_back={}",
                p_frac,
                x,
                p_back
            );
        }
    }

    #[test]
    fn test_exp_neg() {
        assert_eq!(exp_neg(0).unwrap(), SCALE);

        let result = exp_neg(SCALE).unwrap();
        assert!(
            approx_eq(result, 367_879_441_171, 20),
            "exp(-1) = {}, expected ~367879441171",
            result
        );
    }

    #[test]
    fn test_ln_approx() {
        let result = ln_approx(SCALE).unwrap();
        assert!(
            result.unsigned_abs() < SCALE / 1000,
            "ln(1) = {}, expected ~0",
            result
        );

        let e_val: u128 = 2_718_281_828_459;
        let result = ln_approx(e_val).unwrap();
        assert!(
            (result - SCALE_I128).unsigned_abs() < SCALE / 50,
            "ln(e) = {}, expected ~{}",
            result,
            SCALE
        );
    }
}
