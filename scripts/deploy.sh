#!/usr/bin/env bash
# Builds both contracts, uploads the vault code and deploys the factory to
# Stellar Testnet. Writes the result to deployments/testnet.json.
#
# Usage: scripts/deploy.sh
# Uses the Stellar CLI identity named by SPENDGUARD_DEPLOYER (default:
# spendguard-deployer), creating and funding it with Friendbot if it is missing.
set -euo pipefail
cd "$(dirname "$0")/.."

NETWORK=testnet
DEPLOYER="${SPENDGUARD_DEPLOYER:-spendguard-deployer}"
# Circle's Testnet USDC: the classic asset and its Stellar Asset Contract.
USDC_ASSET="USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
WASM_DIR=target/wasm32v1-none/release

if ! stellar keys address "$DEPLOYER" >/dev/null 2>&1; then
  echo "Creating and funding identity '$DEPLOYER'..."
  stellar keys generate "$DEPLOYER" --network "$NETWORK" --fund
fi
DEPLOYER_ADDRESS=$(stellar keys address "$DEPLOYER")

echo "Building contracts..."
stellar contract build >/dev/null

USDC_SAC=$(stellar contract id asset --asset "$USDC_ASSET" --network "$NETWORK")

echo "Uploading vault code..."
WALLET_WASM_HASH=$(stellar contract upload \
  --wasm "$WASM_DIR/spendguard_wallet.wasm" \
  --source-account "$DEPLOYER" --network "$NETWORK")

echo "Deploying factory..."
FACTORY=$(stellar contract deploy \
  --wasm "$WASM_DIR/spendguard_factory.wasm" \
  --source-account "$DEPLOYER" --network "$NETWORK" \
  -- --token "$USDC_SAC" --wallet_wasm_hash "$WALLET_WASM_HASH")

FACTORY_WASM_HASH=$(shasum -a 256 "$WASM_DIR/spendguard_factory.wasm" | cut -d' ' -f1)
LEDGER=$(curl -s -X POST https://soroban-testnet.stellar.org \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"getLatestLedger"}' | sed -E 's/.*"sequence":([0-9]+).*/\1/')

mkdir -p deployments
cat > deployments/testnet.json <<JSON
{
  "network": "testnet",
  "networkPassphrase": "Test SDF Network ; September 2015",
  "rpcUrl": "https://soroban-testnet.stellar.org",
  "factory": "$FACTORY",
  "factoryWasmHash": "$FACTORY_WASM_HASH",
  "walletWasmHash": "$WALLET_WASM_HASH",
  "usdcSac": "$USDC_SAC",
  "usdcAsset": "$USDC_ASSET",
  "deployer": "$DEPLOYER_ADDRESS",
  "deployedAtLedger": $LEDGER,
  "deployedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "sorobanSdk": "30.0.0",
  "stellarCli": "$(stellar --version | head -1 | awk '{print $2}')"
}
JSON

echo
echo "Deployed. deployments/testnet.json:"
cat deployments/testnet.json
echo
echo "Factory: https://stellar.expert/explorer/testnet/contract/$FACTORY"
