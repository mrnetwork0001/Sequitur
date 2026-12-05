#!/usr/bin/env bash
# Download the exact mainnet binaries Sequitur composes with, for local testing:
#   - PREDICT pm-AMM (official)        GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y
#   - Metaplex Token Metadata           metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s
# Read-only; writes to tests/fixtures/ (git-ignored).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/tests/fixtures"
mkdir -p "$OUT"
URL="${MAINNET_RPC:-https://api.mainnet-beta.solana.com}"
solana program dump GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y "$OUT/predict_pm_amm.so" -u "$URL"
solana program dump metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s "$OUT/mpl_token_metadata.so" -u "$URL"
ls -la "$OUT"
