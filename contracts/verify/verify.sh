#!/usr/bin/env bash
# Verifies BINRA contracts on Blockscout (no key) and Etherscan (needs ETHERSCAN_API_KEY).
set -uo pipefail
cd "$(dirname "$0")/../.."
LIST=contracts/verify/contracts.json
COMPILER=$(jq -r .compiler $LIST)
submit() { # $1 api url, $2 extra key param
  local api=$1 key=$2
  jq -c '.contracts[]' $LIST | while read -r c; do
    name=$(jq -r .name <<<"$c"); addr=$(jq -r .address <<<"$c")
    res=$(curl -s -X POST "$api" \
      --data-urlencode "module=contract" --data-urlencode "action=verifysourcecode" ${key:+--data-urlencode "apikey=$key"} \
      --data-urlencode "contractaddress=$addr" --data-urlencode "codeformat=solidity-standard-json-input" \
      --data-urlencode "contractname=$(jq -r .contract <<<"$c")" --data-urlencode "compilerversion=$COMPILER" \
      --data-urlencode "constructorArguements=$(jq -r .constructorArgs <<<"$c")" --data-urlencode "licenseType=3" \
      --data-urlencode "sourceCode@$(jq -r .input <<<"$c")")
    if ! jq -e . >/dev/null 2>&1 <<<"$res"; then echo "$name: the explorer did not answer with JSON (bot protection?), skipped"; continue; fi
    echo "$name $addr -> $res"
    guid=$(jq -r '.result // empty' <<<"$res")
    for i in 1 2 3 4 5 6; do
      sleep 10
      st=$(curl -s -G "$api" --data-urlencode module=contract --data-urlencode action=checkverifystatus --data-urlencode "guid=$guid" ${key:+--data-urlencode "apikey=$key"})
      echo "   status: $st"
      grep -qiE 'Pass|already verified|Fail' <<<"$st" && break
    done
  done
}
if [ -n "${ETHERSCAN_API_KEY:-}" ]; then echo "== Etherscan (robin.etherscan.io)"; submit "https://api.etherscan.io/v2/api?chainid=4663" "$ETHERSCAN_API_KEY"; else echo "== Etherscan skipped: add the ETHERSCAN_API_KEY repository secret"; fi
echo "== Blockscout"; submit "https://robinhoodchain.blockscout.com/api" ""
