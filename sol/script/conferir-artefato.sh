#!/usr/bin/env bash
# Recompila o solcInput do artefato e compara bytecode e deployedBytecode.
# Uso: conferir-artefato.sh [caminho/do/certificado.json]. Sai 0 se igual, 1 se diferente.
set -euo pipefail

SOL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ART="${1:-$SOL_DIR/../src/cadeia/artefato/certificado.json}"
SOLC="${SOLC:-$HOME/Library/Application Support/svm/0.8.34/solc-0.8.34}"
[ -x "$SOLC" ] || SOLC="$HOME/.svm/0.8.34/solc-0.8.34"

V=$(jq -r .solcVersion "$ART")
"$SOLC" --version | grep -q "Version: $V" || { echo "solc errado: o artefato pede $V" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
(cd "$TMP" && jq .solcInput "$ART" | "$SOLC" --standard-json) > "$TMP/out.json"

K=$(jq -r .sourceName "$ART")
falhou=0
for campo in bytecode deployedBytecode; do
  esperado=$(jq -r ".$campo" "$ART")
  obtido="0x$(jq -r --arg k "$K" ".contracts[\$k].Certificado.evm.$campo.object" "$TMP/out.json")"
  if [ "$esperado" = "$obtido" ]; then
    echo "$campo: igual ($(( (${#obtido} - 2) / 2 )) bytes)"
  else
    echo "$campo: DIFERENTE (artefato $(( (${#esperado} - 2) / 2 )) bytes, recompilado $(( (${#obtido} - 2) / 2 )) bytes)"
    falhou=1
  fi
done

# A fonte embutida no artefato tem que ser o .sol do repositório, byte a byte.
if jq -j --arg k "$K" '.solcInput.sources[$k].content' "$ART" | cmp -s - "$SOL_DIR/src/Certificado.sol"; then
  echo "fonte: igual"
else
  echo "fonte: DIFERENTE ($K no artefato x sol/src/Certificado.sol)"
  falhou=1
fi
exit $falhou
