#!/usr/bin/env bash
# Deploy the Sequitur escrow program and initialize its registry.
#
#   ./scripts/deploy.sh devnet
#   ./scripts/deploy.sh mainnet          # asks for typed confirmation
#   RPC_URL=https://<your-rpc> ./scripts/deploy.sh mainnet
#
# Only Sequitur is deployed: markets run on the official PREDICT pm-AMM
# (GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y), already live on both clusters.
# Always passes the cluster explicitly; never relies on your CLI default.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

CLUSTER="${1:-}"
case "$CLUSTER" in
  devnet)  URL="${RPC_URL:-https://api.devnet.solana.com}"; PRIORITY="${PRIORITY_MICROLAMPORTS:-0}" ;;
  mainnet) URL="${RPC_URL:-https://api.mainnet-beta.solana.com}"; PRIORITY="${PRIORITY_MICROLAMPORTS:-200000}" ;;
  *) echo "usage: $0 devnet|mainnet" >&2; exit 1 ;;
esac

WALLET="${DEPLOY_KEYPAIR:-$HOME/.config/solana/id.json}"
SO=target/deploy/sequitur.so
KP=target/deploy/sequitur-keypair.json
[[ -f "$SO" && -f "$KP" ]] || { echo "Missing $SO — run: anchor build" >&2; exit 1; }

PROGRAM_ID="$(solana address -k "$KP")"
DECLARED="$(grep -o 'declare_id!("[^"]*")' programs/sequitur/src/lib.rs | cut -d'"' -f2)"
[[ "$PROGRAM_ID" == "$DECLARED" ]] || { echo "Keypair $PROGRAM_ID does not match declare_id $DECLARED" >&2; exit 1; }

DEPLOYER="$(solana address -k "$WALLET")"
SIZE="$(stat -f %z "$SO" 2>/dev/null || stat -c %s "$SO")"
RENT="$(solana rent "$SIZE" -u "$URL" | awk '/Rent-exempt minimum/ {print $3}')"
NEED="$(echo "$RENT * 1.05 + 0.05" | bc -l)"
HAVE="$(solana balance "$DEPLOYER" -u "$URL" | awk '{print $1}')"
EXISTS=no
solana program show "$PROGRAM_ID" -u "$URL" >/dev/null 2>&1 && EXISTS=yes

cat <<INFO
Cluster      $CLUSTER ($URL)
Program      $PROGRAM_ID  ($SIZE bytes)$([[ $EXISTS == yes ]] && echo "  — already deployed, will upgrade in place")
Deployer     $DEPLOYER (also upgrade authority and registry admin)
Balance      $HAVE SOL
Needs        ~$(printf %.3f "$NEED") SOL (program rent $(printf %.3f "$RENT") + fees; rent is reclaimable if the program is closed)
INFO

if (( $(echo "$HAVE < $NEED" | bc -l) )); then
  echo "Not enough SOL on $CLUSTER for $DEPLOYER." >&2
  exit 1
fi

if [[ "$CLUSTER" == mainnet && "${CONFIRM:-}" != "deploy mainnet" ]]; then
  read -r -p "Type 'deploy mainnet' to spend real SOL: " answer
  [[ "$answer" == "deploy mainnet" ]] || { echo "Aborted."; exit 1; }
fi

ARGS=(program deploy "$SO" --program-id "$KP" --keypair "$WALLET" -u "$URL" --max-sign-attempts 60)
[[ "$EXISTS" == no ]] && ARGS+=(--max-len "$SIZE")
[[ "$CLUSTER" == devnet ]] && ARGS+=(--use-rpc)   # public devnet drops TPU sends; RPC sends are slower but land
(( PRIORITY > 0 )) && ARGS+=(--with-compute-unit-price "$PRIORITY")
echo "→ solana ${ARGS[*]}"
solana "${ARGS[@]}"

echo "→ Initializing registry (admin = deployer)"
(cd app && NEXT_PUBLIC_CLUSTER="$CLUSTER" NEXT_PUBLIC_SOLANA_RPC="$URL" ADMIN_KEYPAIR="$WALLET" npx tsx scripts/init-registry.mts)

cat <<DONE

Sequitur is live on $CLUSTER at $PROGRAM_ID.
Next: build the app with NEXT_PUBLIC_CLUSTER=$CLUSTER (see app/.env.example).
Before real users: consider moving the upgrade authority to a multisig:
  solana program set-upgrade-authority $PROGRAM_ID --new-upgrade-authority <MULTISIG> -u $URL
DONE
