#!/usr/bin/env bash
# Start a fresh local Solana validator with both Sequitur programs preloaded.
# Programs are loaded as *upgradeable* (authority = your Solana CLI keypair), so
# `anchor build && npm run deploy:localnet` can hot-swap them without a restart.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

WALLET="${ANCHOR_WALLET:-$HOME/.config/solana/id.json}"
AUTH="$(solana address -k "$WALLET")"

[[ -f target/deploy/pm_amm.so && -f target/deploy/sequitur.so ]] || {
  echo "Programs not built. Run: anchor build" >&2
  exit 1
}

exec solana-test-validator \
  --ledger "${LEDGER:-.anchor/live-ledger}" \
  --reset \
  --quiet \
  --upgradeable-program JB4K7Uv6vJg3jtJ1Fmq6gdfJSRQQd7XZ7iWFGrReBAvM target/deploy/pm_amm.so "$AUTH" \
  --upgradeable-program 7ZXCxKLZTTPnto5Z4YmLv3vgogFAYEiVhshawoMzzFKp target/deploy/sequitur.so "$AUTH" \
  "$@"
