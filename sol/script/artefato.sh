#!/usr/bin/env bash
# Gera src/cadeia/artefato/certificado.json a partir de sol/src/Certificado.sol.
# Monta o standard JSON input no estilo do Remix (chaves contracts/Certificado.sol e
# @openzeppelin/contracts/...), compila ELE com o solc da versão fixada e tira abi/bytecode
# dessa saída. Idempotente: mesma entrada, mesmo arquivo.
set -euo pipefail

SOL_DIR="$(cd "$(dirname "$0")/.." && pwd)"
RAIZ="$(cd "$SOL_DIR/.." && pwd)"
SAIDA="$RAIZ/src/cadeia/artefato/certificado.json"
SOLC_VERSAO="0.8.34+commit.80d5c536"
SOLC="${SOLC:-$HOME/Library/Application Support/svm/0.8.34/solc-0.8.34}"
[ -x "$SOLC" ] || SOLC="$HOME/.svm/0.8.34/solc-0.8.34"
OZ="$SOL_DIR/dependencies/@openzeppelin-contracts-5.7.0"
CHAVE="contracts/Certificado.sol"

"$SOLC" --version | grep -q "Version: $SOLC_VERSAO" || { echo "solc errado: precisa $SOLC_VERSAO ($SOLC)" >&2; exit 1; }
[ -d "$OZ" ] || { echo "falta $OZ: rode 'forge soldeer install' em sol/" >&2; exit 1; }

TMP="$(mktemp -d)"
trap '[ -n "${MANTER:-}" ] || rm -rf "$TMP"' EXIT
mkdir -p "$TMP/arvore/contracts" "$TMP/arvore/@openzeppelin"
cp "$SOL_DIR/src/Certificado.sol" "$TMP/arvore/$CHAVE"
cp -R "$OZ" "$TMP/arvore/@openzeppelin/contracts"

CONFIG='{"optimizer":{"enabled":false,"runs":200},"evmVersion":"cancun",
  "outputSelection":{"*":{"*":["abi","evm.bytecode","evm.deployedBytecode","metadata"]}}}'

# 1ª passada: o solc lê os imports do disco; a metadata diz a lista completa de fontes.
jq -n --arg k "$CHAVE" --argjson s "$CONFIG" '{language:"Solidity",sources:{($k):{urls:[$k]}},settings:$s}' > "$TMP/descoberta.json"
(cd "$TMP/arvore" && "$SOLC" --standard-json --base-path . --allow-paths . < "$TMP/descoberta.json") > "$TMP/descoberta.out.json"
FONTES=$(jq -r --arg k "$CHAVE" '.contracts[$k].Certificado.metadata | fromjson | .sources | keys[]' "$TMP/descoberta.out.json")
[ -n "$FONTES" ] || { jq '.errors' "$TMP/descoberta.out.json" >&2; exit 1; }

# 2ª passada: input com o conteúdo de cada fonte inline (o que o Sourcify recompila).
echo '{}' > "$TMP/fontes.json"
while IFS= read -r f; do
  jq --arg k "$f" --rawfile c "$TMP/arvore/$f" '. + {($k):{content:$c}}' "$TMP/fontes.json" > "$TMP/f.json" && mv "$TMP/f.json" "$TMP/fontes.json"
done <<< "$FONTES"
jq -n --slurpfile f "$TMP/fontes.json" --argjson s "$CONFIG" '{language:"Solidity",sources:$f[0],settings:$s}' > "$TMP/input.json"

# Compila numa pasta vazia, sem acesso ao disco: prova que o input se basta.
mkdir "$TMP/vazia"
(cd "$TMP/vazia" && "$SOLC" --standard-json < "$TMP/input.json") > "$TMP/out.json"
if jq -e '[.errors[]? | select(.severity=="error")] | length > 0' "$TMP/out.json" >/dev/null; then
  jq '.errors' "$TMP/out.json" >&2; exit 1
fi

mkdir -p "$(dirname "$SAIDA")"
jq -n --arg k "$CHAVE" --arg v "$SOLC_VERSAO" --slurpfile o "$TMP/out.json" --slurpfile i "$TMP/input.json" '
  $o[0].contracts[$k].Certificado as $c |
  {contractName:"Certificado", sourceName:$k, abi:$c.abi,
   bytecode:("0x"+$c.evm.bytecode.object), deployedBytecode:("0x"+$c.evm.deployedBytecode.object),
   solcVersion:$v, evmVersion:"cancun", optimizer:{enabled:false,runs:200}, solcInput:$i[0]}' > "$SAIDA"
echo "ok: $SAIDA ($(jq '.solcInput.sources|length' "$SAIDA") fontes)"
