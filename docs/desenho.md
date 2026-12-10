# Certificados NFT ESPM · desenho v1 · 10/12/2026

Modo conversado. **(dele)** = o Messias disse. **(CTO)** = proposta minha, que ele pode corrigir. Conversa: canal "Certificados NFT ESPM · produto", msgs 1-47. Ataques: `opcoes.md`, `redteam/opcao-1.md`, `redteam/opcao-2.md`, `revisoes/opcoes-a.md`.

## 1. Intenção e porquê

**(dele)** As equipes de alunos de Digital Assets / Finance da ESPM (administração e marketing, nunca programaram) fazem o "Challenger de Cripto": emitir um certificado NFT intransferível na Sepolia, um por membro, e entregar até **segunda 14/12/2026**. A aula de execução é hoje (10/12). O fluxo da aula (Pinata, OpenZeppelin Wizard, IA, Remix, MetaMask, Etherscan) é técnico demais para parte deles. Este site é o **plano B**: a equipe que não terminar na aula termina aqui, sem escrever código.

**(dele)** Além da entrega: a equipe tem acesso ao contrato que criou, pode emitir mais certificados depois e levar as informações para o sistema que ela mesma vai montar ("plugar na solução deles"), com um prompt copia-e-cola.

Material do challenge (fonte do critério): repo `Messias-Olivindo/challenger-cripto-slides` (cópia de leitura em `/tmp/ccs-ler/repo`): `material/Certificado.sol`, `material/certificado.json`, `material/prompt-projeto.txt`, `project/slides/entrega.html`, `passo-*.html`, `erros-*.html`.

## 2. Objetivos (cada um verificável na URL de produção)

1. A equipe conecta a MetaMask; o site só aceita a Sepolia (chainId 11155111) e mostra o saldo.
2. A equipe preenche o metadado num formulário sem campo de dado pessoal e baixa um `certificado.json` no formato de `material/certificado.json`; cola o CID da arte e o do JSON; o site confere que o JSON abre, que `image` aponta para o CID da arte e que a arte abre (falha de gateway = aviso, não bloqueio).
3. A equipe publica o `Certificado.sol` de referência (ERC-721 + EIP-5192) com a própria MetaMask; o dono (`owner()`) é a carteira conectada.
4. A equipe cola os endereços dos membros e emite um certificado por membro, uma transação por vez; endereço inválido, repetido, zero ou o do contrato é recusado antes; membro com `balanceOf > 0` é pulado.
5. A tela de prova mostra, para cada token, `ownerOf`, `tokenURI`, `locked = true` e uma simulação de `transferFrom` que reverte (qualquer nome de erro é decodificado e mostrado); gera o **kit de entrega** (endereço, link Etherscan, dono, CIDs, tokens por membro, resultado da trava) para copiar; tem o botão "Abrir no Remix".
6. Cada certificado tem uma **página pública** (`/c/<contrato>/<id>`) que qualquer pessoa abre sem MetaMask: imagem, dados, dono, "✓ registrado na Sepolia · intransferível", QR para a própria página e botão "copiar trecho" para colar no site da equipe.
7. A tela "Levar para o seu sistema" gera um **prompt de integração** preenchido com os dados da equipe, em duas versões: (a) mostrar e verificar; (b) mostrar, verificar e emitir pela MetaMask.

Entradas no meio **(CTO, do red team)**: "já tenho os CIDs" pula para a publicação; "já tenho contrato" (endereço colado) pula para a emissão, depois de conferir `owner()` = carteira conectada e `supportsInterface(0xb45a3c0e)`. Contrato feito pela equipe na aula (via IA) também vale, desde que passe nessas duas checagens.

Retomada sem banco **(CTO)**: ao conectar, o site acha o contrato da equipe na blockchain (endereços CREATE dos nonces da carteira cujo código bate com o bytecode embutido) e os tokens por `ownerOf(0..n)` até reverter. `localStorage` é só atalho.

## 3. Não-objetivos

- Servidor, banco, login, painel do professor (opção 2, derrubada para 14/12).
- Chave de API do Pinata colada no site (os três ataques derrubaram: mais técnico que o upload; chave mínima também apaga; API sobe privado por padrão).
- Editor visual de arte do certificado: a arte é o PNG da equipe, como na aula.
- Escrever as decisões por escrito (peça 4): é texto da equipe.
- Mainnet: nenhuma carteira, nenhum deploy.
- Hospedar a arte/JSON: continua no Pinata da equipe.

## 4. Anti-objetivos (falha mesmo funcionando)

- O site guardar, pedir ou ver chave privada, frase-semente ou chave de API.
- Um certificado emitido apontando para um CID que não abre (permanente: o contrato não troca URI nem queima).
- Certificado em dobro ou no endereço errado por clique duplo, aba recarregada ou retry.
- A equipe entregar fora do critério do challenge por causa do site.
- Treinar o hábito do golpe: o site nunca pede frase de recuperação, e diz isso na tela.

## 5. Restrições e como o desenho obedece

| restrição | como obedece |
|---|---|
| sem fim comercial; camada grátis | site estático na Vercel Hobby; nada pago |
| nenhuma conta de terceiro nossa além da Vercel | leitura por RPC público sem chave (publicnode, CORS medido 204); verificação de fonte no Sourcify sem chave (CORS medido 204, Sepolia suportada); Pinata é da equipe |
| só testnet; mainnet só com frase do Messias | lista de redes permitidas com uma entrada, 11155111; toda transação leva `chainId` e a MetaMask recusa outra rede (`validation.js:237-241`, red team) |
| nenhum segredo em repo | o site não tem segredo. Testes usam o anvil local (contas de teste públicas do anvil, não são segredo) |
| prazo | link às equipes **sexta 11/12** (12/12 é sábado, 14/12 é segunda; conferido com `date`) |

"Pronto para mainnet" como critério **(CTO)**: a rede é uma entrada única de configuração (chainId, RPC, explorador); `docs/mainnet.md` descreve a troca; um teste roda o fluxo inteiro num anvil com outro chainId mudando só essa entrada. A migração nunca é executada.

## 6. Abordagens

| opção | veredito | por quê |
|---|---|---|
| **1 · assistente só no navegador** (escolhida, dele, msg 47) | de pé com consertos | nada da entrega precisa de servidor; zero segredo; cabe até sexta |
| 2 · servidor + contas | derrubada | custódia de chave e e-mail de aluno, serviço de e-mail = conta de terceiro, não cabe |
| carteira da plataforma assina | descartada | fere "publicado pela própria equipe", cria custódia |
| imagem dentro do contrato, sem IPFS | descartada (decisão A revertida) | fere a peça 2 da entrega ("imagem e JSON no IPFS") |

## 7. O que ele decidiu

- Plataforma para **esta turma**, plano B de quem não terminar a aula de hoje (msg 20).
- Um contrato por equipe; a equipe tem acesso ao contrato que criou (msg 16).
- Certificado é NFT na blockchain com imagem de certificado (msg 12).
- A equipe pode emitir mais certificados depois e levar as informações ao site dela (msg 41).
- Prompt copia-e-cola para plugar na plataforma que a equipe fizer (msg 44).
- Escopo: opção 1 + página pública + prompt de integração (msg 47).

## 8. Propostas do CTO dentro do escopo (ele corrige ao aprovar)

- **Stack:** Vite + React + TypeScript + viem; SPA estática com rewrite para `/c/...` no `vercel.json`. Sem dependência de serviço pago. Next.js não traz nada que um site estático precise.
- **Contrato:** o `material/Certificado.sol` sem mudança, compilado com as configurações padrão do Remix (EVM cancun, sem otimização, a versão de compilador que o Remix usa hoje: **não medido**, o Líder Blockchain anota); bytecode, ABI e o "standard JSON input" embutidos no site, para a verificação no Sourcify e para bater com o "At Address" do Remix.
- **Trecho para colar (tela 6):** `<iframe>` da página pública em modo compacto (`/c/<contrato>/<id>?embed=1`). Simples para o leigo; depende do nosso site no ar. Quem quiser independência usa o prompt (tela 7).
- **Prompt de integração:** no molde do `material/prompt-projeto.txt` (português simples, regras: só Sepolia, nunca frase-semente, nenhum dado pessoal no metadado). Traz endereço, chainId, ABI mínima (`safeMint`, `ownerOf`, `tokenURI`, `locked`, `owner`), CID do metadado, RPC público. Não é escrito para uma ferramenta específica.
- **Gateways:** tenta 2-3 gateways IPFS públicos em sequência; todos bloqueados (firewall de escola, medido na rede Inteli) = aviso "use o roteador do celular", como no slide `passo-a3`.
- **Gás:** antes de cada passo, `estimateGas × gasPrice`; faltando saldo, mostra quanto falta e o link do faucet do Google (o mesmo da aula).
- **Teste real na Sepolia antes das equipes:** o Líder Blockchain cria uma carteira de testnet do time (chave em `~/.config/fabrica/segredos/`, modo 600). Saldo: tentar um faucet sem cadastro (**não medido** se existe hoje); se não houver, o Messias manda 0,02 SepoliaETH da MetaMask dele para essa carteira (uma transferência, sem conta nova). O E2E roda o fluxo inteiro, 1-7, na URL de produção com essa carteira.

## 9. O que fica com o time

Layout e textos das telas (português simples, voz da aula); componentes; como a retomada guarda atalho; ordem de RPCs de fallback; formato exato do kit e dos dois prompts, desde que tragam os campos do §2; testes (anvil local para contrato e fluxo; carteira injetada de teste no navegador).

## 10. Pendências que não bloqueiam a construção

- **Critério 3 da entrega** ("conferidas no Remix e no Etherscan"): o Messias decide se a tela de prova vale; enquanto isso, o botão "Abrir no Remix" + verificação no Sourcify cobrem o literal.
- **Ferramenta que as equipes usam para o sistema delas:** se ele souber, o prompt é testado nela; se não, numa IA genérica.
- **Crédito extra do Claude já gasto (2,1 na leitura de uso, meta 0):** origem não medida; com o Coordenador.

## 11. Respostas ao builder check (`builder-check.md`, 6 perguntas)

Calls do CTO (o Messias confere ao ler):

| # | pergunta | resposta (CTO) |
|---|---|---|
| 1 | gateway não abre: emitir libera ou trava? | **Trava por padrão.** Libera só com a caixa "abri o JSON e a arte no celular e funcionou", com o aviso de que o erro é permanente. Arte confere por `<img>` (não precisa de CORS); JSON por `fetch` em 2-3 gateways; o Líder Frontend mede o CORS de cada gateway antes de escolher. Corrige o §2.2: "aviso" vira "trava com confirmação". |
| 2 | página pública aceita qualquer contrato? | Aceita qualquer contrato da Sepolia. Selo **"✓ contrato de certificado reconhecido"** só quando o bytecode bate com o de referência; senão, "contrato não reconhecido: confira no Etherscan", sem selo verde. Renderização defensiva: metadado só como texto, imagem só por `<img>`, nenhum HTML do metadado, limite de tamanho. |
| 3 | contrato da equipe feito via IA | Além de `owner()` e `supportsInterface(0xb45a3c0e)`: simula `safeMint(address,string)` a partir do dono (`eth_call`) e `transferFrom` a partir de um dono de token; se o mint não simula, recusa com "este contrato não tem a função de emitir do padrão da aula: publique o de referência". |
| 4 | só desktop ou celular? | **Desktop com a extensão MetaMask** (como na aula) para as telas 1-5 e 7. Página pública (6) funciona no celular, só leitura. WalletConnect fica de fora (pede conta de terceiro). |
| 6 | JSON por equipe ou por emissão? | Um JSON por equipe por padrão (como na aula): a tela 4 usa um CID só. Emissões "depois" podem usar outro modelo: a tela 4 aceita trocar o CID do lote. Campos editáveis: nome, descrição, Emissor, Data, Identificador; Transferível fixo em "não". Emissor sem valor padrão. |

Só o Messias responde: #5 (URL definitiva e por quanto tempo o site fica no ar).

## 12. Resposta do Messias ao builder check #5 (msg 51)

**(dele)** Plano grátis da Vercel (Hobby), site no ar sem prazo, com o QR code. Endereço proposto pelo CTO e não contestado: `certificados-espm.vercel.app` (o DevOps confirma que o nome está livre ao criar o projeto; se não estiver, o mais próximo, e o CTO avisa no canal antes de qualquer QR ser gerado). Leitura do CTO: o trecho `<iframe>` da tela 6 continua; se ele quis dizer que o QR basta e o trecho sai, ele corrige ao aprovar.
