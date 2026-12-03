#!/usr/bin/env bash
# Deploy pm_amm + sequitur to Solana devnet and fund the app's server authority.
#
#   ./scripts/deploy-devnet.sh            # deploy + fund authority with 2 SOL
#   AUTHORITY_SOL=3 ./scripts/deploy-devnet.sh
#
# Always targets devnet explicitly (never your CLI default cluster).
# Programs are deployed at their exact size (cheapest rent). Before upgrading
# with a larger build later, run: solana program extend <PROGRAM_ID> <BYTES> -u devnet
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

URL="https://api.devnet.solana.com"
WALLET="${ANCHOR_WALLET:-$HOME/.config/solana/id.json}"
AUTHORITY_SOL="${AUTHORITY_SOL:-2}"
KEYS_DIR="$ROOT/.devnet-keys"

PROGRAMS=(pm_amm sequitur)

for p in "${PROGRAMS[@]}"; do
  [[ -f "target/deploy/$p.so" && -f "target/deploy/$p-keypair.json" ]] || {
    echo "Missing target/deploy/$p.so — run: anchor build" >&2
    exit 1
  }
done

DEPLOYER="$(solana address -k "$WALLET")"
balance_sol() { solana balance "$1" -u "$URL" | awk '{print $1}'; }

# Rent for each program's data account, plus the largest temporary deploy buffer
# (a buffer the size of the program is funded during deploy and refunded after).
need=0
peak_buffer=0
for p in "${PROGRAMS[@]}"; do
  id="$(solana address -k "target/deploy/$p-keypair.json")"
  if solana program show "$id" -u "$URL" >/dev/null 2>&1; then
    echo "• $p already deployed at $id (will upgrade in place)"
  fi
  size="$(stat -f %z "target/deploy/$p.so" 2>/dev/null || stat -c %s "target/deploy/$p.so")"
  rent="$(solana rent "$size" -u "$URL" | awk '/Rent-exempt minimum/ {print $3}')"
  need="$(echo "$need + $rent" | bc -l)"
  if (( $(echo "$rent > $peak_buffer" | bc -l) )); then peak_buffer="$rent"; fi
done
need="$(echo "$need + $peak_buffer + $AUTHORITY_SOL + 0.1" | bc -l)"
have="$(balance_sol "$DEPLOYER")"

printf "Deployer %s has %.3f devnet SOL; this deploy needs about %.3f SOL.\n" "$DEPLOYER" "$have" "$need"
if (( $(echo "$have < $need" | bc -l) )); then
  echo "Not enough devnet SOL. Top up $DEPLOYER at https://faucet.solana.com (devnet) and re-run." >&2
  exit 1
fi

for p in "${PROGRAMS[@]}"; do
  size="$(stat -f %z "target/deploy/$p.so" 2>/dev/null || stat -c %s "target/deploy/$p.so")"
  echo "→ Deploying $p ($size bytes)"
  solana program deploy "target/deploy/$p.so" \
    --program-id "target/deploy/$p-keypair.json" \
    --keypair "$WALLET" \
    --max-len "$size" \
    -u "$URL"
done

# Server authority: creates markets, the test-USDC mint and resolves sandbox pairs.
mkdir -p "$KEYS_DIR"
if [[ ! -f "$KEYS_DIR/authority.json" ]]; then
  solana-keygen new --no-bip39-passphrase --silent -o "$KEYS_DIR/authority.json" >/dev/null
fi
AUTH="$(solana address -k "$KEYS_DIR/authority.json")"
echo "→ Funding server authority $AUTH with $AUTHORITY_SOL SOL"
solana transfer "$AUTH" "$AUTHORITY_SOL" --allow-unfunded-recipient \
  --keypair "$WALLET" -u "$URL" >/dev/null

cat <<EOF

Done. Programs are live on devnet.
Start the app against devnet (first page load seeds the demo pairs, ~1–2 min):

  cp app/.env.devnet.example app/.env.local
  npm run dev

Set Phantom / Solflare to Devnet before connecting.
EOF
