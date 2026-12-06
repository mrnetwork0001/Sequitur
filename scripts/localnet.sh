#!/usr/bin/env bash
# Start a fresh local validator that mirrors mainnet:
#   - the official PREDICT pm-AMM binary at its mainnet address (GV1F…)
#   - Metaplex Token Metadata (PREDICT creates outcome-token metadata)
#   - a USDC stand-in mint at the mainnet USDC address, mintable by a local key
#   - Sequitur, upgradeable by your CLI keypair (hot-swap with `anchor deploy`)
# Fetch the mainnet binaries once with ./scripts/fetch-programs.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

WALLET="${ANCHOR_WALLET:-$HOME/.config/solana/id.json}"
AUTH="$(solana address -k "$WALLET")"
KEYS_DIR="${SEQUITUR_KEYS_DIR:-$ROOT/.localnet-keys}"
USDC=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v

[[ -f target/deploy/sequitur.so ]] || { echo "Sequitur not built. Run: anchor build" >&2; exit 1; }
[[ -f tests/fixtures/predict_pm_amm.so && -f tests/fixtures/mpl_token_metadata.so ]] || {
  echo "Missing mainnet binaries. Run: ./scripts/fetch-programs.sh" >&2
  exit 1
}

mkdir -p "$KEYS_DIR" .anchor
[[ -f "$KEYS_DIR/usdc-mint-authority.json" ]] ||
  solana-keygen new --no-bip39-passphrase --silent -o "$KEYS_DIR/usdc-mint-authority.json"
python3 scripts/usdc-fixture.py "$USDC" \
  "$(solana address -k "$KEYS_DIR/usdc-mint-authority.json")" .anchor/usdc-mint.json

exec solana-test-validator \
  --ledger "${LEDGER:-.anchor/live-ledger}" \
  --reset \
  --quiet \
  --limit-ledger-size 50000000 \
  --bpf-program GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y tests/fixtures/predict_pm_amm.so \
  --bpf-program metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s tests/fixtures/mpl_token_metadata.so \
  --upgradeable-program 7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp target/deploy/sequitur.so "$AUTH" \
  --account "$USDC" .anchor/usdc-mint.json \
  "$@"
