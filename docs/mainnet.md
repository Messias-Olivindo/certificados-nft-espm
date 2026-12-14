# Levar os certificados para a mainnet

> ## ⚠️ Aviso
> **A migração só acontece com a frase do próprio Messias, escrita por ele, na hora.**
> **Nenhuma carteira de mainnet existe. Nenhum deploy de mainnet foi feito.**
> Este documento descreve o passo a passo. Ninguém o executou.

## O que muda: só a entrada da rede

Hoje o site emite certificados numa rede de testes. Para ir à mainnet, troca-se **uma
coisa só**: a entrada `Network` dentro de `NETWORKS_ALLOWED`.

- A entrada fica em `src/chain/network.ts`: `export const NETWORKS_ALLOWED: Network[]`, hoje
  com uma entrada só (Sepolia, `chainId: 11155111`). O site usa
  `NETWORK = NETWORKS_ALLOWED[0]`.
- O tipo `Network` fica em `src/contracts/types.ts`, com os campos `chainId`, `nome`, `rpcs`,
  `explorador`, `gatewaysIpfs` e `faucet`. `faucet` é `string` obrigatória no tipo, então
  na mainnet ela vira `''` ou o tipo passa a aceitar ausência.

| campo | rede de testes (hoje) | mainnet |
|---|---|---|
| `chainId` | o da testnet | o da rede principal escolhida (Ethereum = `1`) |
| `nome` | nome da testnet | nome da rede principal |
| `rpcs` | RPCs públicos da testnet | RPCs da rede principal (de preferência um com contrato e SLA) |
| `explorador` | explorador da testnet | explorador da rede principal |
| `gatewaysIpfs` | os mesmos | podem ficar os mesmos |
| `faucet` | link do faucet | **nenhum**: na mainnet não existe ETH de graça |

## O que NÃO muda

- **O contrato.** `sol/src/Certificado.sol` é o mesmo, byte a byte.
- **O artefato.** `src/chain/artifact/certificate.json` é o mesmo: mesma ABI, mesmo
  bytecode, mesmo `solcInput`. A verificação no Sourcify usa o mesmo `solcInput` nas
  duas redes.
- O deploy na mainnet gera um contrato **novo**, com endereço novo. Os certificados da
  rede de testes não passam para lá.

## Riscos (leia antes de trocar)

1. **Gás custa dinheiro de verdade.** Cada deploy e cada emissão paga taxa em ETH real.
   O deploy deste contrato tem ~11,8 KB de código e o otimizador está desligado, então o
   deploy é caro. Um erro que obriga refazer o deploy custa de novo.
2. **Certificado emitido errado não se desfaz.** O certificado é permanente e
   intransferível (EIP-5192). Nome errado, aluno errado, carteira errada: fica lá. O
   contrato não tem função de queima nem de correção. A única saída é emitir outro, e o
   errado continua visível para sempre.
3. **A URI é imutável.** O `tokenURI` gravado na emissão não muda. Se o arquivo no IPFS
   sumir (ninguém mantendo o pin), o certificado aponta para o vazio.
4. **A chave do dono controla toda a emissão.** Quem tiver a chave privada do dono do
   contrato emite certificado em nome da ESPM, para quem quiser. Perder a chave = nunca
   mais emitir nesse contrato. Vazar a chave = qualquer um emite.
5. **RPC público não tem SLA.** Pode cair, limitar pedidos ou devolver dado atrasado no
   meio de uma emissão. Para mainnet, prefira um provedor com contrato.
6. **Phishing de frase-semente.** Ninguém legítimo pede a frase-semente: nem o site, nem
   o suporte, nem um "verificador". Quem pede a frase quer a chave do dono.
7. **`renounceOwnership` e `transferOwnership` existem no contrato.** Vêm do `Ownable`
   do OpenZeppelin 5, que o contrato herda. O site não chama nenhuma das duas, mas
   qualquer carteira com a chave do dono consegue chamar direto no contrato.
   - **Renunciar** deixa o contrato sem dono: ninguém nunca mais emite certificado nele.
     Não tem volta.
   - **Transferir para um endereço errado** (erro de digitação, carteira sem chave) passa
     o poder de emitir para esse endereço. Não tem volta sem a chave dele.

## Passo a passo da troca (não executado)

1. Messias decide a rede principal e escreve, na hora, a frase autorizando a migração.
2. Messias cria a carteira de mainnet do dono, ele mesmo, fora de qualquer agente. A
   frase-semente fica só com ele.
3. Carregar ETH real nessa carteira, o suficiente para o deploy e as primeiras emissões.
4. No código: trocar a entrada de `NETWORKS_ALLOWED` em `src/chain/network.ts` pelos valores
   da mainnet da tabela acima (é ela que vira `NETWORK`). Nada mais muda.
5. Rodar `sol/script/conferir-artefato.sh`: tem que sair `0` (artefato íntegro).
6. Deploy do contrato pela carteira do dono, com `bytecode` do artefato +
   `abi.encode(endereço do dono)`.
7. Conferir que o código implantado é o `deployedBytecode` do artefato (`cast code`
   comparado byte a byte) e que `owner()` é o endereço do dono.
8. Verificar o contrato no Sourcify com o `solcInput` do artefato.
9. Emitir **um** certificado de teste para uma carteira do próprio Messias e conferir no
   explorador antes de liberar o uso.
