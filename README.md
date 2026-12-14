# Certificados NFT ESPM

[![CI](https://github.com/Messias-Olivindo/certificados-nft-espm/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Messias-Olivindo/certificados-nft-espm/actions/workflows/ci.yml)
[![Versão](https://img.shields.io/github/v/release/Messias-Olivindo/certificados-nft-espm?label=vers%C3%A3o)](https://github.com/Messias-Olivindo/certificados-nft-espm/releases/latest)
![Rede](https://img.shields.io/badge/rede-Sepolia%20(testnet)-blue)

Assistente web para equipes de alunos da ESPM criarem, entregarem e provarem certificados NFT intransferíveis na rede de testes Sepolia, sem escrever código.

**Produção: <https://certificados-espm.vercel.app>**

> **Só testnet.** O site aceita apenas a Sepolia (`chainId` 11155111). Nenhum deploy nem carteira de mainnet existe. Ver [Segurança e limites](#segurança-e-limites).

| Notebook (1440 px) | Celular (412 px) |
|---|---|
| ![Tela inicial no notebook: próximo passo e os 5 passos](docs/img/inicio-notebook.png) | ![Tela inicial no celular: próximo passo e os 5 passos](docs/img/inicio-celular.png) |

*Capturas da produção (versão v0.3.0), sem carteira conectada.*

## Para quem é e o que a pessoa faz

Para equipes de alunos de Digital Assets / Finance da ESPM (administração e marketing) que precisam emitir um certificado NFT por membro no "Challenger de Cripto" ([desenho](docs/desenho.md), seção 1). Cada equipe publica o **próprio** contrato e fica dona dele. O site guia em 5 passos:

| # | Passo | Rota | O que acontece |
|---|---|---|---|
| 1 | **Criar** | `/criar` | Monta a arte (modelo do site ou PNG/JPG de até 1 MB) e as informações; com o código da turma, envia arte e JSON ao IPFS. |
| 2 | **Publicar** | `/publicar` | Publica o contrato `Certificado` na Sepolia pela MetaMask da equipe. A carteira que publica vira a dona. |
| 3 | **Entregar** | `/emitir` | Cola os endereços dos membros, confirma numa folha ("Entregar a N membros?") e emite 1 certificado por membro, com 1 confirmação da MetaMask cada. |
| 4 | **Prova** | `/prova` | Lê da blockchain dono, `tokenURI` e `locked` de cada certificado, simula uma transferência (que tem de ser recusada), oferece a verificação da fonte no Sourcify e monta o kit de entrega. |
| 5 | **Site** | `/integracao` | Gera um texto pronto para uma IA ligar o certificado ao site da equipe. Cada certificado também tem página pública em `/c/:contrato/:id`. |

Quem já tem arte no IPFS ou um contrato publicado pode pular passos pelos painéis "Já tenho os códigos (CID)" e "Já tenho um contrato".

## Como funciona

```mermaid
flowchart TD
  subgraph S1["Criar: o servidor decide"]
    A["Navegador do aluno"] -->|"1. arte, campos e código da turma"| B["/api/ipfs<br/>função na Vercel"]
    B -->|"2. refaz o SVG e o JSON e sobe os dois"| C["Pinata<br/>IPFS"]
    C -.->|"3. CID da arte e CID do JSON"| B
    B -.->|"4. devolve os dois CIDs"| A
  end
  subgraph S2["Publicar e Entregar: a MetaMask do aluno decide"]
    A2["Navegador do aluno"] -->|"5. pede assinatura"| W["MetaMask do aluno"]
    W -->|"6. publica o contrato e emite, 1 transação por membro"| E["Contrato Certificado<br/>Sepolia"]
  end
  subgraph S3["Página pública: só leitura"]
    P["/c/:contrato/:id"] -->|"lê o certificado por RPC público"| E2["Contrato na Sepolia"]
    P -->|"abre JSON e arte por gateway IPFS"| C2["IPFS"]
  end
  S1 --> S2 --> S3
```

Cada bloco é um momento do fluxo, na ordem dos passos do site. O `tokenURI` gravado em cada certificado aponta para o JSON no IPFS. Quem decide em cada ponto:

| Ponto | Quem decide | Onde está no código |
|---|---|---|
| Código da turma, prazo (`ATE`) e dado pessoal | **O servidor**, antes de falar com o Pinata. Sem o código certo, o pedido não aprende nem o prazo nem as regras. | `api/ipfs.ts` |
| Chave do Pinata | **Só o servidor** (`PINATA_JWT`). O navegador nunca a vê. | `api/ipfs.ts` |
| SVG e JSON do certificado | **O servidor** os refaz a partir dos campos. Nunca aceita SVG pronto. | `src/certificate/` |
| Assinar e enviar transação | **A MetaMask do aluno.** O site nunca vê chave privada nem frase de recuperação. | `src/chain/chain.ts`, `src/session/wallet.ts` |
| Quem pode emitir | **O dono do contrato** (`safeMint` é `onlyOwner`). | `sol/src/Certificado.sol` |
| Qual rede vale | **O código**: a lista `NETWORKS_ALLOWED` tem uma entrada só (Sepolia). | `src/chain/network.ts` |
| Página pública | **Ninguém**: lê a blockchain e o IPFS direto do navegador, sem MetaMask. | `src/screens/public/` |

## Contrato

`sol/src/Certificado.sol`: ERC-721 com `ERC721URIStorage` e `Ownable` do OpenZeppelin, mais EIP-5192 (soulbound).

- `safeMint(to, uri)`: só o dono emite. Os ids começam em 0 e crescem de 1 em 1.
- **Intransferível:** qualquer transferência entre carteiras reverte com `CertificadoIntransferivel`. `locked(tokenId)` devolve sempre `true`.
- **Sem função pública de queima ou de correção.** Certificado emitido errado não se desfaz; a única saída é emitir outro.
- `renounceOwnership` e `transferOwnership` existem (vêm do `Ownable`). O site não as chama. Detalhes em [`docs/mainnet.md`](docs/mainnet.md), seção "Riscos".
- Compilado com solc 0.8.34, EVM `cancun`, otimizador desligado ([`sol/foundry.toml`](sol/foundry.toml)). O bytecode que o site publica fica em `src/chain/artifact/certificate.json`; [`sol/README.md`](sol/README.md) explica como é gerado e conferido.

## Stack

Versões lidas de `package.json` e `sol/` (faixas semver; as versões exatas estão em `package-lock.json` e `sol/soldeer.lock`).

| Camada | Tecnologia |
|---|---|
| Site | React `^19.3.1`, React Router `^7.18.7`, TypeScript `^6.0.3`, Vite `^8.4.2` (SPA estática) |
| Blockchain no navegador | viem `^2.58.10` |
| QR code | qrcode `^1.5.4` |
| Servidor | 1 função Vercel em Node: `api/ipfs.ts` (limite de 10 s, em `vercel.json`) |
| Testes | Vitest `^5.1.2`, Testing Library, jsdom; anvil (Foundry) para os testes de cadeia |
| Qualidade | ESLint `^10.16.0` (com `typescript-eslint`) e `tsc -b` |
| Contrato | Solidity 0.8.34, OpenZeppelin Contracts 5.7.0, forge-std 1.17.0, Foundry (Soldeer) |
| Hospedagem | Vercel |
| Armazenamento da arte | IPFS, via Pinata |

Node `>=22` (`engines` no `package.json`; o CI usa 22).

## Rodar localmente

**Pré-requisitos:** Node 22 ou mais novo, npm e [Foundry](https://book.getfoundry.sh/getting-started/installation) (`forge` e `anvil`). Sem o Foundry, só os testes de cadeia e do contrato ficam de fora.

```bash
npm ci                 # instala as dependências do lockfile
npm run dev            # servidor de desenvolvimento (Vite)
```

`npm run dev` serve só o site. **`/api/ipfs` não existe nele** (a resposta é 404), então o envio do passo Criar não funciona localmente; o servidor é coberto pelos testes de `api/`. Publicar e Entregar pedem uma MetaMask na Sepolia com um pouco de SepoliaETH.

```bash
npm test               # vitest run (todos os testes, inclusive api/)
npm run lint           # eslint .
npm run typecheck      # tsc -b
npm run build          # grava public/version.json, roda tsc -b e vite build
```

Os testes de `src/chain/` sobem um **anvil local**. Com `anvil` no `PATH` (`export PATH="$HOME/.foundry/bin:$PATH"`) eles rodam; sem ele, são pulados (o CI roda com anvil). O teste `src/chain/sepolia.test.ts` é uma rodada manual na Sepolia real e só roda se `SEPOLIA_CHAVE_ARQUIVO` apontar para um arquivo com chave de testnet; sem a variável, pula.

Contrato:

```bash
cd sol
forge soldeer install              # baixa OpenZeppelin e forge-std para sol/dependencies/ (fora do git)
forge test                         # test/Certificado.t.sol
./script/conferir-artefato.sh      # recompila e compara com src/chain/artifact/certificate.json; sai 0 se bate
```

`conferir-artefato.sh` precisa do solc 0.8.34 instalado pelo Foundry (`~/.svm/0.8.34/` ou `~/Library/Application Support/svm/0.8.34/`); ver [`sol/README.md`](sol/README.md).

## Variáveis de ambiente

Só os nomes e o que fazem. **Nunca coloque valores no repositório** (`.env*` está no `.gitignore`).

| Variável | Quem lê | Para quê | Onde configurar |
|---|---|---|---|
| `CODIGO_TURMA` | `api/ipfs.ts` | Código que a turma digita no passo Criar. Conferido primeiro, em tempo constante. Ausente = todo envio é recusado. | Vercel: Settings → Environment Variables |
| `PINATA_JWT` | `api/ipfs.ts` | Chave (JWT) da API do Pinata, usada só no servidor para subir arte e JSON. Ausente = o envio falha com "O serviço de arquivos não respondeu". | Vercel: Settings → Environment Variables |
| `ATE` | `api/ipfs.ts` | Prazo do envio, no formato `AAAA-MM-DD`; vale até 23:59:59 (fuso -03:00) desse dia. **Ausente ou inválida fecha o envio.** | Vercel: Settings → Environment Variables |
| `COMMIT_SHA`, `VERCEL_GIT_COMMIT_SHA` | `scripts/version.mjs` (build) | Opcionais. Gravam o sha em `public/version.json`; sem elas usa `git rev-parse HEAD` e, sem git, `dev`. | CI / Vercel (automático) |
| `SEPOLIA_CHAVE_ARQUIVO` | `src/chain/sepolia.test.ts` | Opcional. Caminho de um arquivo com chave de **testnet** para a rodada manual na Sepolia. | Só na sua máquina |

## Deploy

- **Só pela CLI da Vercel**, a partir de um checkout limpo do sha da `main`: `vercel deploy --prod`. É decisão do projeto não usar a integração Git da Vercel: um push não gera deploy.
- **Fluxo:** ramo de trabalho → PR para `develop` (CI) → PR de `develop` para `main` (CI) → deploy pela CLI → tag `vX.Y.Z` e release. O merge é feito por quem mantém o repositório.
- **Conferir o que está no ar:** `https://certificados-espm.vercel.app/version.json` devolve `{"sha": "..."}` do commit publicado.
- **Tags:** `v0.2.0` e `v0.3.0` (redesign de usabilidade).
- **CI** (`.github/workflows/ci.yml`): `lint`, `typecheck`, `npm test` (com anvil) e `build`; `gitleaks` (procura segredo no histórico); `forge test` em `sol/`.

## Estrutura de pastas

| Pasta | O que tem |
|---|---|
| `src/screens/` | Telas: `home` (início, passos e cartões de bloqueio), `create` (Criar), `chain` (Publicar, Entregar e Prova), `integration` (Site), `public` (página pública `/c/:contrato/:id`). |
| `src/chain/` | Cliente viem, rede permitida (`network.ts`) e o artefato do contrato (`artifact/certificate.json`). |
| `src/contracts/` | Tipos e contratos entre as camadas (`types.ts`, `session.ts`, `certificate.ts`) e as regras de interface (`ui.md`). |
| `src/certificate/` | Regras do certificado, SVG e JSON. Código puro, usado no navegador (prévia) e no servidor (arquivo final). |
| `src/metadata/`, `src/kit/`, `src/prompt/` | Validação e conferência dos CIDs; kit de entrega; prompt de integração. |
| `src/session/` | Conexão com a carteira e a Sessão da equipe, guardada no navegador. |
| `src/ui/` | Casca do site (topo com carteira, passos) e componentes de interface. |
| `api/` | A função Vercel `ipfs.ts` e seus testes. |
| `sol/` | Contrato `Certificado.sol`, testes Foundry e scripts do artefato. |
| `scripts/` | `version.mjs`, que grava a versão no build. |
| `docs/` | Desenho, passo a passo da mainnet, tabela de nomes e imagens deste README. |

## Segurança e limites

- **Nunca mainnet.** A lista `NETWORKS_ALLOWED` tem só a Sepolia. A troca de rede só acontece com autorização escrita do mantenedor, na hora, e o passo a passo, com os riscos, está em [`docs/mainnet.md`](docs/mainnet.md). Nenhum deploy de mainnet foi feito.
- **Frase de recuperação:** o site nunca a pede, nem pede chave privada; diz isso na tela.
- **Código da turma:** protege a conta do Pinata contra uso por estranhos. Fica só no servidor; não é salvo no navegador nem registrado em log.
- **Dado pessoal barrado** no servidor e na tela: e-mail, CPF, sequência de 6 ou mais dígitos (possível RA) e rótulos como "nome", "aluno" ou "membro". O certificado é público.
- **Entrega é permanente.** Por isso há uma folha de confirmação antes de entregar, que avisa quantas confirmações a MetaMask vai pedir.
- **Nenhum segredo no repositório:** `.env*` fica fora do git e o `gitleaks` roda no CI.
- **Cabeçalhos:** todas as rotas, menos `/c/*`, saem com `frame-ancestors 'none'` e `X-Frame-Options: DENY`. A página pública pode ser embutida em `<iframe>` (`?embed=1`).
- **Dependências externas sem garantia:** RPCs públicos da Sepolia, gateways IPFS públicos (Pinata, 4everland, ipfs.io) e Sourcify podem cair ou limitar pedidos. Redes de escola podem bloquear os gateways; o site avisa e trava a entrega até conferir a arte.

**O que não foi testado:** MetaMask real operada por uma pessoa, celular físico, leitor de tela, o clique final de "Entregar agora" na produção e duas abas reais ao mesmo tempo (o caso das duas abas é provado só em jsdom). O QA de produção da v0.3.0 foi feito sem nenhuma transação em rede real.

## Documentação

- [`docs/desenho.md`](docs/desenho.md): desenho original do produto (10/12/2026). Alguns nomes de pasta mudaram depois; a tabela antigo → novo está em [`docs/v2-pr1-nomes-ingles.md`](docs/v2-pr1-nomes-ingles.md).
- [`docs/mainnet.md`](docs/mainnet.md): como levar à mainnet, riscos e passo a passo (não executado).
- [`sol/README.md`](sol/README.md): contrato, compilador e artefato.
- [`src/contracts/ui.md`](src/contracts/ui.md): regras de interface (paleta, componentes, textos).
