# sol/ — contrato Certificado (ERC-721 intransferível, EIP-5192)

`src/Certificado.sol` é cópia byte a byte do material da tarefa. Não editar.

## Como usar

```bash
cd sol
forge soldeer install        # baixa OZ e forge-std para sol/dependencies/ (fora do git)
forge test                   # testes em test/Certificado.t.sol
./script/artefato.sh         # gera ../src/cadeia/artefato/certificado.json
./script/conferir-artefato.sh  # recompila o solcInput do artefato; sai 0 se bate, 1 se não
```

Dependências (versão travada em `soldeer.lock`): `@openzeppelin-contracts` 5.7.0 e `forge-std` 1.17.0.
Remapping: `@openzeppelin/contracts/=dependencies/@openzeppelin-contracts-5.7.0/`.

## Compilador: solc 0.8.34+commit.80d5c536 (medido em 10/12/2026)

É a versão padrão do Remix IDE hoje.

- Fonte: `package.json` do `remix-project-org/remix-project`, branch `master`
  (commit `6c1b836355915e9d60499ed85df39a6da26e95f8`, 09/12/2026) e também a tag da
  última release `v2.6.17` (25/11/2026), linha 7:
  `"defaultVersion": "soljson-v0.8.34+commit.80d5c536.js",`
  https://github.com/remix-project-org/remix-project/blob/master/package.json
- Quem lê: `libs/remix-ui/solidity-compiler/src/lib/compiler-container.tsx`
  (`defaultVersion: packageJson.defaultVersion`).
- `https://binaries.soliditylang.org/bin/list.json` diz `"latestRelease": "0.9.0"`, mas o
  Remix não usa essa por padrão, e 0.9.0 não atende `pragma solidity ^0.8.27`. O mesmo
  `list.json` lista `"0.8.34": "soljson-v0.8.34+commit.80d5c536.js"`.

### EVM: cancun (desvio do padrão do Remix, registrado)

O Remix, com evmVersion "default", não manda `evmVersion` ao compilador
(`libs/remix-solidity/src/compiler/compiler-input.ts`: `if (opts.evmVersion.toLowerCase() == 'default') opts.evmVersion = null`),
então vale o padrão do próprio solc 0.8.34, que é **osaka** (medido: metadata de uma
compilação sem `evmVersion` sai com `"evmVersion":"osaka"`). O critério da tarefa manda
**cancun**; está em `foundry.toml` e no `solcInput`. Quem for verificar no Remix precisa
escolher EVM `cancun` e otimizador desligado.

## Artefato (`src/cadeia/artefato/certificado.json`)

- `solcInput` é o standard JSON input completo, com as 21 fontes inline. Chaves no estilo
  do Remix: o contrato é **`contracts/Certificado.sol`** (pasta padrão do workspace do
  Remix); as dependências são `@openzeppelin/contracts/...`.
- `bytecode`/`deployedBytecode`/`abi` saem da compilação desse mesmo `solcInput` pelo
  binário solc 0.8.34 (não do `forge build`, cujas chaves de fonte mudam a metadata e o
  bytecode). O script compila numa pasta vazia para provar que o input se basta.
- `bytecode` é o creation code sem argumento do construtor; o deploy concatena
  `abi.encode(initialOwner)`.
- O solc é procurado em `~/Library/Application Support/svm/0.8.34/solc-0.8.34` (macOS) ou
  `~/.svm/0.8.34/solc-0.8.34`; `SOLC=/caminho` sobrescreve. O script recusa outra versão.
