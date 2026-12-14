# V2-PR1: nomes do código em inglês (tabela antigo → novo)

Gerada pelo próprio rename (TypeScript Language Service) a partir do código em `c8a0a47`. Serve para o CTO atualizar o T-14 e o F7v1.

- **121 arquivos movidos/renomeados** (seção 1)
- **128 nomes exportados** renomeados (seção 2)
- **707 nomes locais** (variáveis, parâmetros, funções internas) renomeados (seção 3)

## O que NÃO mudou (regra do CTO)

- Contrato Solidity (`Certificado`, `CertificadoIntransferivel`) e ABI; o JSON do artefato mudou só de pasta/nome do arquivo (`src/chain/artifact/certificate.json`), conteúdo idêntico.
- Chaves do `localStorage`: `espm.sessao.v1`, `espm.envio`, `espm.equipe`.
- Nomes de campos guardados no navegador e valores (`conexao`, `arte`, `cidArte`, `campos`, `contrato`, `resultados`, `gerada`/`colada`, `status`) e campos do JSON do IPFS / corpo do `/api/ipfs`.
- Rotas (`/criar /publicar /emitir /prova /c/… /integracao`) e todo texto que aparece na tela.
- **Nomes de propriedades/campos de objetos e de métodos do objeto `chain`** (por exemplo `rotulo`, `onLiberado`, `chain.emitir`) ficaram como estão, exceto os campos das props de componente `Props`/`ScreenProps` e os campos de `MODULES`. Ver o PR para o motivo.

## 1. Arquivos e pastas

| antigo | novo |
|---|---|
| `src/cadeia/artefato/certificado.json` | `src/chain/artifact/certificate.json` |
| `src/cadeia/cadeia.test.ts` | `src/chain/chain.test.ts` |
| `src/cadeia/cadeia.ts` | `src/chain/chain.ts` |
| `src/cadeia/cadeia.unit.test.ts` | `src/chain/chain.unit.test.ts` |
| `src/cadeia/fixtures/runtime-osaka.json` | `src/chain/fixtures/runtime-osaka.json` |
| `src/cadeia/index.ts` | `src/chain/index.ts` |
| `src/cadeia/rede.ts` | `src/chain/network.ts` |
| `src/cadeia/referencia.test.ts` | `src/chain/reference.test.ts` |
| `src/cadeia/referencia.ts` | `src/chain/reference.ts` |
| `src/cadeia/sepolia.test.ts` | `src/chain/sepolia.test.ts` |
| `src/certificado/arte.ts` | `src/certificate/artwork.ts` |
| `src/certificado/envio.test.ts` | `src/certificate/submission.test.ts` |
| `src/certificado/envio.ts` | `src/certificate/submission.ts` |
| `src/certificado/fixtures.ts` | `src/certificate/fixtures.ts` |
| `src/certificado/index.ts` | `src/certificate/index.ts` |
| `src/certificado/node.test.ts` | `src/certificate/node.test.ts` |
| `src/certificado/pedido.test.ts` | `src/certificate/request.test.ts` |
| `src/certificado/pedido.ts` | `src/certificate/request.ts` |
| `src/certificado/regras.ts` | `src/certificate/rules.ts` |
| `src/certificado/svg.test.ts` | `src/certificate/svg.test.ts` |
| `src/certificado/svg.ts` | `src/certificate/svg.ts` |
| `src/contracts/certificado.ts` | `src/contracts/certificate.ts` |
| `src/contracts/rotas.md` | `src/contracts/routes.md` |
| `src/contracts/sessao.ts` | `src/contracts/session.ts` |
| `src/contracts/tipos.ts` | `src/contracts/types.ts` |
| `src/kit/KitEntrega.test.tsx` | `src/kit/DeliveryKit.test.tsx` |
| `src/kit/KitEntrega.tsx` | `src/kit/DeliveryKit.tsx` |
| `src/kit/formatarKit.test.ts` | `src/kit/formatKit.test.ts` |
| `src/kit/formatarKit.ts` | `src/kit/formatKit.ts` |
| `src/kit/montarKit.test.ts` | `src/kit/buildKit.test.ts` |
| `src/kit/montarKit.ts` | `src/kit/buildKit.ts` |
| `src/metadado/conferirCids.ts` | `src/metadata/verifyCids.ts` |
| `src/metadado/erros.ts` | `src/metadata/errors.ts` |
| `src/metadado/formato.ts` | `src/metadata/format.ts` |
| `src/metadado/gerarMetadado.ts` | `src/metadata/generateMetadata.ts` |
| `src/metadado/metadado.test.ts` | `src/metadata/metadata.test.ts` |
| `src/metadado/validacao.ts` | `src/metadata/validation.ts` |
| `src/prompt/constantes.ts` | `src/prompt/constants.ts` |
| `src/prompt/gerarPrompt.test.ts` | `src/prompt/generatePrompt.test.ts` |
| `src/prompt/gerarPrompt.ts` | `src/prompt/generatePrompt.ts` |
| `src/sessao/Conectar.test.tsx` | `src/session/Connect.test.tsx` |
| `src/sessao/Conectar.tsx` | `src/session/Connect.tsx` |
| `src/sessao/ConectarErros.test.tsx` | `src/session/ConnectErrors.test.tsx` |
| `src/sessao/aoVivo.test.tsx` | `src/session/live.test.tsx` |
| `src/sessao/armazenamento.test.ts` | `src/session/storage.test.ts` |
| `src/sessao/armazenamento.ts` | `src/session/storage.ts` |
| `src/sessao/carteira.test.tsx` | `src/session/wallet.test.tsx` |
| `src/sessao/carteira.ts` | `src/session/wallet.ts` |
| `src/sessao/carteiraFalsa.ts` | `src/session/walletFake.ts` |
| `src/sessao/tituloDaArte.ts` | `src/session/titleOfArtwork.ts` |
| `src/sessao/usarSessao.test.tsx` | `src/session/useSession.test.tsx` |
| `src/sessao/usarSessao.ts` | `src/session/useSession.ts` |
| `src/telas/cadeia/ConferenciaEmitir.tsx` | `src/screens/chain/IssueVerification.tsx` |
| `src/telas/cadeia/ErroEnvio.tsx` | `src/screens/chain/SubmissionError.tsx` |
| `src/telas/cadeia/PainelCids.test.tsx` | `src/screens/chain/CidsPanel.test.tsx` |
| `src/telas/cadeia/PainelCids.tsx` | `src/screens/chain/CidsPanel.tsx` |
| `src/telas/cadeia/ResultadoConferencia.tsx` | `src/screens/chain/VerificationResult.tsx` |
| `src/telas/cadeia/TelaEmitir.test.tsx` | `src/screens/chain/IssueScreen.test.tsx` |
| `src/telas/cadeia/TelaEmitir.tsx` | `src/screens/chain/IssueScreen.tsx` |
| `src/telas/cadeia/TelaProva.test.tsx` | `src/screens/chain/ProofScreen.test.tsx` |
| `src/telas/cadeia/TelaProva.tsx` | `src/screens/chain/ProofScreen.tsx` |
| `src/telas/cadeia/TelaPublicar.test.tsx` | `src/screens/chain/PublishScreen.test.tsx` |
| `src/telas/cadeia/TelaPublicar.tsx` | `src/screens/chain/PublishScreen.tsx` |
| `src/telas/cadeia/cadeia.css` | `src/screens/chain/chain.css` |
| `src/telas/cadeia/caixaDisponivel.ts` | `src/screens/chain/checkboxAvailable.ts` |
| `src/telas/cadeia/cid.test.ts` | `src/screens/chain/cid.test.ts` |
| `src/telas/cadeia/cid.ts` | `src/screens/chain/cid.ts` |
| `src/telas/cadeia/envio.test.ts` | `src/screens/chain/submission.test.ts` |
| `src/telas/cadeia/envio.ts` | `src/screens/chain/submission.ts` |
| `src/telas/cadeia/estado.ts` | `src/screens/chain/state.ts` |
| `src/telas/cadeia/index.ts` | `src/screens/chain/index.ts` |
| `src/telas/cadeia/ipfsFalso.ts` | `src/screens/chain/ipfsFake.ts` |
| `src/telas/cadeia/migracao.test.ts` | `src/screens/chain/migration.test.ts` |
| `src/telas/cadeia/props.ts` | `src/screens/chain/props.ts` |
| `src/telas/cadeia/rastros.test.ts` | `src/screens/chain/traces.test.ts` |
| `src/telas/cadeia/rastros.ts` | `src/screens/chain/traces.ts` |
| `src/telas/cadeia/usarConferenciaAoEntrar.ts` | `src/screens/chain/useVerificationOnEnter.ts` |
| `src/telas/criar/Criar.css` | `src/screens/create/Create.css` |
| `src/telas/criar/Criar.rota.test.tsx` | `src/screens/create/Create.route.test.tsx` |
| `src/telas/criar/Criar.test.tsx` | `src/screens/create/Create.test.tsx` |
| `src/telas/criar/Criar.tsx` | `src/screens/create/Create.tsx` |
| `src/telas/criar/ListaCampos.tsx` | `src/screens/create/FieldList.tsx` |
| `src/telas/criar/Previa.tsx` | `src/screens/create/Preview.tsx` |
| `src/telas/criar/Resultado.tsx` | `src/screens/create/Result.tsx` |
| `src/telas/criar/enviar.test.ts` | `src/screens/create/submit.test.ts` |
| `src/telas/criar/enviar.ts` | `src/screens/create/submit.ts` |
| `src/telas/criar/montarPrevia.ts` | `src/screens/create/buildPreview.ts` |
| `src/telas/criar/padrao.ts` | `src/screens/create/defaults.ts` |
| `src/telas/criar/redesenhar.test.ts` | `src/screens/create/redraw.test.ts` |
| `src/telas/criar/redesenhar.ts` | `src/screens/create/redraw.ts` |
| `src/telas/inicio/CriarStub.tsx` | `src/screens/home/CreateStub.tsx` |
| `src/telas/inicio/EmitirModulo.tsx` | `src/screens/home/IssueModule.tsx` |
| `src/telas/inicio/Inicio.test.tsx` | `src/screens/home/Home.test.tsx` |
| `src/telas/inicio/Inicio.tsx` | `src/screens/home/Home.tsx` |
| `src/telas/inicio/JaTenhoContrato.test.tsx` | `src/screens/home/AlreadyHaveContract.test.tsx` |
| `src/telas/inicio/JaTenhoContrato.tsx` | `src/screens/home/AlreadyHaveContract.tsx` |
| `src/telas/inicio/Modulos.test.tsx` | `src/screens/home/Modules.test.tsx` |
| `src/telas/inicio/NaoEncontrada.test.tsx` | `src/screens/home/NotFound.test.tsx` |
| `src/telas/inicio/NaoEncontrada.tsx` | `src/screens/home/NotFound.tsx` |
| `src/telas/inicio/ProvaModulo.tsx` | `src/screens/home/ProofModule.tsx` |
| `src/telas/inicio/PublicarModulo.tsx` | `src/screens/home/PublishModule.tsx` |
| `src/telas/inicio/Requisitos.tsx` | `src/screens/home/Requirements.tsx` |
| `src/telas/inicio/modulos.ts` | `src/screens/home/modules.ts` |
| `src/telas/inicio/usarEstadoCadeia.test.tsx` | `src/screens/home/useChainState.test.tsx` |
| `src/telas/inicio/usarEstadoCadeia.ts` | `src/screens/home/useChainState.ts` |
| `src/telas/integracao/Integracao.css` | `src/screens/integration/Integration.css` |
| `src/telas/integracao/Integracao.test.tsx` | `src/screens/integration/Integration.test.tsx` |
| `src/telas/integracao/Integracao.tsx` | `src/screens/integration/Integration.tsx` |
| `src/telas/publica/PaginaPublica.test.tsx` | `src/screens/public/PublicPage.test.tsx` |
| `src/telas/publica/PaginaPublica.tsx` | `src/screens/public/PublicPage.tsx` |
| `src/telas/publica/buscarJson.test.ts` | `src/screens/public/fetchJson.test.ts` |
| `src/telas/publica/buscarJson.ts` | `src/screens/public/fetchJson.ts` |
| `src/telas/publica/derivar.test.ts` | `src/screens/public/derive.test.ts` |
| `src/telas/publica/derivar.ts` | `src/screens/public/derive.ts` |
| `src/telas/publica/publica.css` | `src/screens/public/public.css` |
| `src/ui/AjudaTermo.tsx` | `src/ui/TermHelp.tsx` |
| `src/ui/Aviso.tsx` | `src/ui/Notice.tsx` |
| `src/ui/Botao.tsx` | `src/ui/Button.tsx` |
| `src/ui/Campo.tsx` | `src/ui/Field.tsx` |
| `src/ui/Modulo.tsx` | `src/ui/Module.tsx` |
| `src/ui/PainelSessao.tsx` | `src/ui/SessionPanel.tsx` |

## 2. Nomes exportados

| antigo | novo | tipo |
|---|---|---|
| `AjudaTermo` | `TermHelp` | função |
| `ArtefatoCompleto` | `CompleteArtifact` | tipo |
| `Aviso` | `Notice` | função |
| `Botao` | `Button` | função |
| `Cadeia` | `Chain` | tipo |
| `CadeiaReal` | `RealChain` | tipo |
| `Campo` | `Field` | função |
| `CausaErro` | `ErrorCause` | tipo |
| `ChecagemContrato` | `ContractCheck` | tipo |
| `CodigosGuardados` | `SavedCodes` | função |
| `Conectar` | `Connect` | função |
| `Conexao` | `Connection` | tipo |
| `Conferencia` | `Verification` | tipo |
| `ConferenciaCids` | `CidsVerification` | tipo |
| `ConferenciaEmitir` | `IssueVerification` | função |
| `CorTexto` | `ColorText` | tipo |
| `Criar` | `Create` | função |
| `CriarStub` | `CreateStub` | função |
| `Custo` | `Cost` | tipo |
| `DadosIntegracao` | `IntegrationData` | tipo |
| `EmitirModulo` | `IssueModule` | função |
| `Endereco` | `Address` | tipo |
| `ErroEnvio` | `SubmissionError` | função |
| `ErroIpfs` | `IpfsError` | tipo |
| `ErroTela` | `ScreenError` | tipo |
| `ErrosForm` | `FormErrors` | tipo |
| `EstadoAssistente` | `AssistantState` | tipo |
| `EstadoGateway` | `GatewayState` | tipo |
| `FormMetadado` | `MetadataForm` | tipo |
| `Fundo` | `Background` | tipo |
| `Imagem` | `Image` | tipo |
| `Inicio` | `Home` | função |
| `Integracao` | `Integration` | função |
| `IpfsFalso` | `IpfsFake` | tipo |
| `JaTenhoContrato` | `AlreadyHaveContract` | função |
| `KitEntrega` | `DeliveryKit` | função |
| `ListaCampos` | `FieldList` | função |
| `Mensagem` | `Message` | tipo |
| `Metadado` | `Metadata` | tipo |
| `MimeArte` | `ArtworkMime` | tipo |
| `Modulo` | `Module` | função |
| `NaoEncontrada` | `NotFound` | função |
| `PaginaPublica` | `PublicPage` | função |
| `PainelCids` | `CidsPanel` | função |
| `PainelSessao` | `SessionPanel` | função |
| `PedidoIpfs` | `IpfsRequest` | tipo |
| `Previa` | `Preview` | função |
| `PropsTela` | `ScreenProps` | tipo |
| `ProvaModulo` | `ProofModule` | função |
| `PublicarModulo` | `PublishModule` | função |
| `Rede` | `Network` | tipo |
| `Requisitos` | `Requirements` | função |
| `RespostaIpfs` | `IpfsResponse` | tipo |
| `Resultado` | `Result` | função |
| `ResultadoArte` | `ArtworkResult` | tipo |
| `ResultadoBusca` | `SearchResult` | tipo |
| `ResultadoConferencia` | `VerificationResult` | função |
| `ResultadoEmissao` | `IssuanceResult` | tipo |
| `ResultadoPedido` | `RequestResult` | tipo |
| `ResultadoPrevia` | `PreviewResult` | tipo |
| `ResultadoRedesenho` | `RedrawResult` | tipo |
| `Sessao` | `Session` | tipo |
| `StatusEmissao` | `IssuanceStatus` | tipo |
| `Tamanho` | `Size` | tipo |
| `TelaEmitir` | `IssueScreen` | função |
| `TelaProva` | `ProofScreen` | função |
| `TelaPublicar` | `PublishScreen` | função |
| `ValidacaoEnderecos` | `AddressesValidation` | tipo |
| `VersaoPrompt` | `PromptVersion` | tipo |
| `Visao` | `View` | tipo |
| `aplicarFalhas` | `applyFailures` | função |
| `assinar` | `sign` | função |
| `bateComReferencia` | `matchesWithReference` | função |
| `buscarJson` | `fetchJson` | função |
| `caminhoIpfs` | `pathIpfs` | função |
| `camposPadrao` | `fieldsDefault` | função |
| `carregarCompleto` | `loadComplete` | função |
| `conferirCids` | `verifyCids` | função |
| `criarCadeia` | `createChain` | função |
| `decidirImagem` | `decideImage` | função |
| `decodificarEstrito` | `decodeStrict` | função |
| `descreverErro` | `describeError` | função |
| `desserializar` | `deserialize` | função |
| `ehRecusa` | `isRefusal` | função |
| `enviarPedido` | `submitRequest` | função |
| `escaparXml` | `escapeXml` | função |
| `formatarEth` | `formatEth` | função |
| `formatarKit` | `formatKit` | função |
| `gerarMetadado` | `generateMetadata` | função |
| `gerarPrompt` | `generatePrompt` | função |
| `gravar` | `save` | função |
| `gravarContrato` | `saveContract` | função |
| `guardarEnvio` | `saveSubmission` | função |
| `inspecionarSvg` | `inspectSvg` | função |
| `instalarCarteira` | `installWallet` | função |
| `lerArte` | `readArtwork` | função |
| `lerEnvio` | `readSubmission` | função |
| `lerSessao` | `readSession` | função |
| `limparRastros` | `clearTraces` | função |
| `limparSessao` | `clearSession` | função |
| `mensagemDoErro` | `messageOfError` | função |
| `mensagemErro` | `messageError` | função |
| `mesEAnoPorExtenso` | `monthAndYearInFull` | função |
| `mesclar` | `merge` | função |
| `mimeDaAssinatura` | `mimeOfSignature` | função |
| `montarJson` | `buildJson` | função |
| `montarKit` | `buildKit` | função |
| `montarPrevia` | `buildPreview` | função |
| `montarSvg` | `buildSvg` | função |
| `normalizar` | `normalize` | função |
| `normalizarRotulo` | `normalizeLabel` | função |
| `novoCampo` | `newField` | função |
| `passoSeguinte` | `nextStep` | função |
| `prazoEncerrado` | `deadlineClosed` | função |
| `procurarDadoPessoal` | `findDataPersonal` | função |
| `redesenhar` | `redraw` | função |
| `resumoTrava` | `summaryLock` | função |
| `rotuloBarrado` | `labelBanned` | função |
| `semCbor` | `withoutCbor` | função |
| `serializar` | `serialize` | função |
| `simularIpfs` | `simulateIpfs` | função |
| `tituloDaArte` | `titleOfArtwork` | função |
| `traduzirErro` | `translateError` | função |
| `traduzirLinha` | `translateRow` | função |
| `validarCid` | `validateCid` | função |
| `validarCids` | `validateCids` | função |
| `validarForm` | `validateForm` | função |
| `validarPedido` | `validateRequest` | função |

## 3. Nomes locais (variáveis, parâmetros, funções internas)

| antigo | novo | declarações |
|---|---|---|
| `abaA` | `tabA` | 1 |
| `abaB` | `tabB` | 1 |
| `aberto` | `open` | 1 |
| `aborto` | `abortController` | 1 |
| `abre` | `open` | 1 |
| `abreviar` | `abbreviate` | 2 |
| `abrir` | `open` | 1 |
| `abrirArte` | `openArtwork` | 1 |
| `abrirCompartilhar` | `openShare` | 1 |
| `abrirJson` | `openJson` | 1 |
| `acao` | `action` | 2 |
| `aceitar` | `accept` | 1 |
| `Achado` | `Finding` | 2 |
| `achado` | `finding` | 2 |
| `achado0` | `finding0` | 1 |
| `achados` | `findings` | 2 |
| `aguardarPreparo` | `awaitPreparation` | 1 |
| `ajuda` | `help` | 1 |
| `alerta` | `alert` | 11 |
| `ALTURA` | `HEIGHT` | 1 |
| `ALTURA_EMBED` | `HEIGHT_EMBED` | 1 |
| `alvo` | `target` | 3 |
| `alvos` | `targets` | 1 |
| `ano` | `year` | 1 |
| `antigo` | `old` | 1 |
| `aoEnviar` | `onSubmit` | 1 |
| `aoEscolherArquivo` | `onChooseFile` | 1 |
| `aoLiberarCodigos` | `onReleaseCodes` | 1 |
| `aoMudar` | `onChange` | 1 |
| `aoMudarOutraAba` | `onChangeOtherTab` | 1 |
| `aoProgredir` | `onProgress` | 4 |
| `aoPublicar` | `onPublish` | 4 |
| `aoTeclar` | `onKeypress` | 2 |
| `arquivo` | `file` | 7 |
| `ARQUIVO` | `FILE` | 1 |
| `arquivoB` | `fileB` | 1 |
| `arrastando` | `dragging` | 1 |
| `arte` | `artwork` | 11 |
| `Arte` | `Artwork` | 1 |
| `ARTE` | `ARTWORK` | 3 |
| `ARTE_A` | `ARTWORK_A` | 2 |
| `ARTE_B` | `ARTWORK_B` | 2 |
| `ARTE_EMBED_MAX` | `ARTWORK_EMBED_MAX` | 1 |
| `ARTE_GUARDADA` | `ARTWORK_SAVED` | 1 |
| `ARTE_OK` | `ARTWORK_OK` | 1 |
| `ArteDoLote` | `BatchArtwork` | 1 |
| `arteDuvida` | `artworkDoubt` | 1 |
| `arteOk` | `artworkOk` | 1 |
| `assinarSinal` | `signSignal` | 1 |
| `assinatura` | `signature` | 1 |
| `ASSINATURA` | `SIGNATURE` | 1 |
| `ASSINATURA_JPEG` | `SIGNATURE_JPEG` | 1 |
| `ASSINATURA_PNG` | `SIGNATURE_PNG` | 1 |
| `assinaturas` | `signatures` | 1 |
| `ate` | `until` | 2 |
| `ativo` | `active` | 2 |
| `atributosDeEvento` | `attributesOfEvent` | 1 |
| `atual` | `current` | 6 |
| `atualizar` | `update` | 10 |
| `atualizarSessao` | `updateSession` | 1 |
| `aviso` | `notice` | 11 |
| `AVISO` | `NOTICE` | 2 |
| `AVISO_CID` | `NOTICE_CID` | 1 |
| `AVISO_COTA` | `NOTICE_QUOTA` | 1 |
| `AVISO_ERRO` | `NOTICE_ERROR` | 1 |
| `bate` | `matches` | 1 |
| `binario` | `binary` | 4 |
| `bloco` | `block` | 1 |
| `bloco1` | `block1` | 1 |
| `BLOCO_LEITURA` | `BLOCK_READING` | 1 |
| `bloqueado` | `blocked` | 2 |
| `bloqueio` | `block` | 1 |
| `BONS` | `GOOD` | 1 |
| `botao` | `button` | 3 |
| `BOTAO` | `BUTTON` | 1 |
| `BotaoCopiar` | `ButtonCopy` | 1 |
| `botaoEmitir` | `buttonIssue` | 1 |
| `botaoProva` | `buttonProof` | 1 |
| `botoes` | `buttons` | 2 |
| `bruto` | `raw` | 3 |
| `buscar` | `fetch` | 1 |
| `cabecalho` | `header` | 1 |
| `cacheNavegador` | `browserCache` | 1 |
| `cadeia` | `chain` | 4 |
| `cadeiaMock` | `mockChain` | 1 |
| `caixa` | `checkbox` | 9 |
| `caixaA` | `checkboxA` | 1 |
| `caixaB` | `checkboxB` | 1 |
| `caixaDisponivel` | `checkboxAvailable` | 1 |
| `caixaEquipe` | `checkboxTeam` | 1 |
| `caixaPrevia` | `previewCheckbox` | 5 |
| `caixaVale` | `checkboxCounts` | 1 |
| `caminho` | `path` | 3 |
| `campo` | `field` | 3 |
| `CAMPO` | `FIELD` | 1 |
| `campoCid` | `fieldCid` | 2 |
| `campoContrato` | `fieldContract` | 1 |
| `campoId` | `fieldId` | 1 |
| `campos` | `fields` | 16 |
| `CAMPOS` | `FIELDS` | 1 |
| `camposOk` | `fieldsOk` | 1 |
| `cancelar` | `cancel` | 2 |
| `carrega` | `loads` | 1 |
| `carregar` | `load` | 2 |
| `carregarImagem` | `loadImage` | 1 |
| `Cartao` | `CertificateCard` | 1 |
| `carteira` | `wallet` | 7 |
| `carteiraConferida` | `walletVerified` | 1 |
| `carteiraFalsa` | `walletFake` | 1 |
| `carteiraMudou` | `walletChanged` | 1 |
| `casos` | `cases` | 1 |
| `causa` | `cause` | 5 |
| `causaErro` | `causeError` | 1 |
| `chainIdRede` | `chainIdNetwork` | 1 |
| `chamadas` | `calls` | 1 |
| `chamadasAoControle` | `callsOnControl` | 1 |
| `chave` | `key` | 4 |
| `CHAVE_ASSISTENTE_ANTIGO` | `KEY_ASSISTANT_OLD` | 1 |
| `CHAVE_ENVIO` | `KEY_SUBMISSION` | 1 |
| `CHAVE_EQUIPE` | `KEY_TEAM` | 1 |
| `CHAVE_SESSAO` | `KEY_SESSION` | 1 |
| `chaves` | `keys` | 1 |
| `CHAVES_RASTROS` | `KEYS_TRACES` | 1 |
| `checar` | `check` | 1 |
| `checarAtalho` | `checkShortcut` | 1 |
| `checarContrato` | `checkContract` | 1 |
| `CHEIA` | `FULL` | 1 |
| `cheio` | `full` | 1 |
| `CID_ARTE` | `CID_ARTWORK` | 2 |
| `CID_CONTROLE` | `CID_CONTROL` | 1 |
| `CID_NOVO_ARTE` | `CID_NEW_ARTWORK` | 1 |
| `CID_NOVO_JSON` | `CID_NEW_JSON` | 1 |
| `CID_VALIDO` | `CID_VALID` | 2 |
| `cidArte` | `cidArtwork` | 14 |
| `cidLimpo` | `cidClean` | 1 |
| `cidSessao` | `cidSession` | 1 |
| `claroNoClaro` | `lightOnLight` | 2 |
| `classificarErroPinata` | `classifyErrorPinata` | 1 |
| `clicar` | `click` | 2 |
| `codigo` | `code` | 8 |
| `Codigo` | `Code` | 1 |
| `codigos` | `codes` | 1 |
| `codigoTurma` | `codeClass` | 1 |
| `colarNoPainel` | `pasteInPanel` | 1 |
| `comAssinatura` | `withSignature` | 1 |
| `comCampo` | `withField` | 1 |
| `completo` | `complete` | 1 |
| `comSessao` | `withSession` | 1 |
| `comSessaoCid` | `withSessionCid` | 1 |
| `comValor` | `withValue` | 2 |
| `conectado` | `connected` | 1 |
| `conectar` | `connect` | 4 |
| `conectarComContrato` | `connectWithContract` | 1 |
| `conectarComContratoDeOutra` | `connectWithContractOfOther` | 1 |
| `conectarComoA` | `connectAsA` | 1 |
| `conexao` | `connection` | 9 |
| `CONEXAO` | `CONNECTION` | 4 |
| `conf` | `verification` | 5 |
| `conferindo` | `verifying` | 1 |
| `conferir` | `verify` | 1 |
| `conferirComCaixa` | `verifyWithCheckbox` | 1 |
| `confirmado` | `confirmed` | 1 |
| `confirmarEquipe` | `confirmTeam` | 1 |
| `confirmarInterrupcao` | `confirmInterruption` | 1 |
| `confirmou` | `confirmed` | 1 |
| `construir` | `build` | 1 |
| `conta` | `account` | 8 |
| `CONTA` | `ACCOUNT` | 3 |
| `contador` | `counter` | 1 |
| `contas` | `accounts` | 6 |
| `conteudo` | `content` | 2 |
| `conteudoArquivo` | `contentFile` | 1 |
| `continuar` | `continueValue` | 1 |
| `continuarCom` | `continueWith` | 1 |
| `contrato` | `contract` | 40 |
| `CONTRATO` | `CONTRACT` | 9 |
| `CONTRATO_A` | `CONTRACT_A` | 1 |
| `contratos` | `contract` | 1 |
| `contratoValido` | `contractValid` | 1 |
| `coordenada` | `coordinate` | 1 |
| `copiado` | `copied` | 2 |
| `copiar` | `copy` | 5 |
| `cor` | `color` | 2 |
| `CORES` | `COLORS` | 1 |
| `cores` | `colors` | 1 |
| `corpo` | `body` | 17 |
| `corpoDoPost` | `bodyOfPost` | 1 |
| `cortar` | `crop` | 1 |
| `cru` | `raw` | 3 |
| `ctl` | `controller` | 2 |
| `culpados` | `culprits` | 3 |
| `custo` | `cost` | 2 |
| `custoFalhou` | `costFailed` | 1 |
| `custoWei` | `costWei` | 1 |
| `dados` | `data` | 2 |
| `dataValida` | `dataValid` | 1 |
| `de` | `of` | 1 |
| `de_novo` | `again` | 1 |
| `declara` | `declares` | 1 |
| `declarado` | `declared` | 1 |
| `depois` | `after` | 1 |
| `descricao` | `description` | 6 |
| `DESCRICAO_PADRAO` | `DESCRIPTION_DEFAULT` | 1 |
| `descritoPor` | `describedBy` | 1 |
| `desenhar` | `draw` | 1 |
| `destaque` | `highlight` | 1 |
| `DESTINOS_TRAVA` | `DESTINATIONS_LOCK` | 1 |
| `detalhe` | `detail` | 4 |
| `detalhes` | `details` | 3 |
| `dia` | `day` | 1 |
| `digitar` | `type` | 2 |
| `discreto` | `discreet` | 1 |
| `DO_MODULO_EMITIR` | `OF_MODULE_ISSUE` | 1 |
| `dono` | `owner` | 4 |
| `DONO` | `OWNER` | 1 |
| `ehDigitos` | `isDigits` | 1 |
| `ehEndereco` | `isAddress` | 1 |
| `ehIncerto` | `isUncertain` | 1 |
| `ehNumero` | `isNumber` | 1 |
| `ehObj` | `isObj` | 1 |
| `ehObjeto` | `isObject` | 1 |
| `ehPngOuJpeg` | `isPngOrJpeg` | 1 |
| `ehRede` | `isNetwork` | 2 |
| `ehRedeErrada` | `isNetworkWrong` | 1 |
| `ehSaldo` | `isBalance` | 1 |
| `ehTexto` | `isText` | 1 |
| `emCurso` | `inProgress` | 1 |
| `emissor` | `issuer` | 1 |
| `emitido` | `issued` | 2 |
| `emitidos` | `issued` | 1 |
| `emitindo` | `issuing` | 1 |
| `emitir` | `issue` | 2 |
| `emitirLista` | `issueList` | 1 |
| `emitirModulos` | `issueModules` | 1 |
| `encerrado` | `closed` | 1 |
| `encher` | `fill` | 1 |
| `ENDERECO` | `ADDRESS` | 1 |
| `enderecos` | `addresses` | 1 |
| `ENTIDADES` | `ENTITIES` | 1 |
| `entrada` | `entry` | 1 |
| `enviado` | `sent` | 1 |
| `enviando` | `sending` | 3 |
| `enviandoRef` | `sendingRef` | 3 |
| `enviar` | `submit` | 3 |
| `envioEmCurso` | `submissionInProgress` | 1 |
| `envios` | `submissions` | 6 |
| `equipe` | `team` | 2 |
| `errado` | `wrong` | 1 |
| `erro` | `error` | 17 |
| `ERRO_FORMATO` | `ERROR_FORMAT` | 1 |
| `ERRO_PESADA` | `ERROR_HEAVY` | 1 |
| `erroArte` | `errorArtwork` | 1 |
| `erroDigitacao` | `errorTyping` | 1 |
| `erroLegivel` | `errorReadable` | 1 |
| `ErroLike` | `ErrorLike` | 1 |
| `erros` | `errors` | 3 |
| `erroSourcify` | `errorSourcify` | 1 |
| `escala` | `scale` | 1 |
| `escolherArquivo` | `chooseFile` | 1 |
| `escolherArte` | `chooseArtwork` | 1 |
| `escolherModo` | `chooseMode` | 1 |
| `escrever` | `write` | 2 |
| `espera` | `wait` | 2 |
| `esperado` | `expected` | 4 |
| `esperaDo429` | `waitOf429` | 1 |
| `esperar` | `wait` | 1 |
| `ESPERAS_ESTIMAR_MS` | `WAITS_ESTIMATE_MS` | 1 |
| `espiao` | `spy` | 7 |
| `estado` | `state` | 9 |
| `Estado` | `State` | 1 |
| `estadoDe` | `stateOf` | 1 |
| `estados` | `states` | 1 |
| `estilo` | `style` | 1 |
| `estimar` | `estimate` | 3 |
| `estimativa` | `estimate` | 1 |
| `estranho` | `strange` | 1 |
| `evento` | `event` | 1 |
| `EVM_VERSAO` | `EVM_VERSION` | 1 |
| `executar` | `run` | 1 |
| `exigir` | `require` | 1 |
| `exigirConta` | `requireAccount` | 1 |
| `existentes` | `existing` | 2 |
| `falha` | `failure` | 6 |
| `FALHA_GERAL` | `FAILURE_GENERAL` | 1 |
| `falhados` | `failed` | 1 |
| `falharam` | `failed` | 1 |
| `falhou` | `failed` | 3 |
| `falso` | `fake` | 1 |
| `FALSO_CRIACAO` | `FAKE_CREATION` | 1 |
| `FALSO_RUNTIME` | `FAKE_RUNTIME` | 1 |
| `falta` | `missing` | 2 |
| `FALTA` | `MISSING` | 2 |
| `faltaWei` | `missingWei` | 3 |
| `fase` | `phase` | 1 |
| `faz` | `does` | 7 |
| `fechado` | `closed` | 2 |
| `fila` | `queue` | 3 |
| `fim` | `end` | 5 |
| `fim1` | `end1` | 1 |
| `finais` | `final` | 1 |
| `folga` | `slack` | 1 |
| `fonte` | `source` | 3 |
| `Fonte` | `Source` | 1 |
| `fonteCarregada` | `sourceLoaded` | 2 |
| `fontes` | `fonts` | 1 |
| `fora` | `outside` | 1 |
| `FORA_DO_XML` | `OUTSIDE_OF_XML` | 1 |
| `FORMATO_ATE` | `FORMAT_UNTIL` | 1 |
| `formatoOk` | `formatOk` | 1 |
| `formulario` | `form` | 1 |
| `FRASE` | `PHRASE` | 2 |
| `FRASE_SEM_SAFEMINT` | `PHRASE_WITHOUT_SAFEMINT` | 1 |
| `fundo` | `background` | 7 |
| `fundoOk` | `backgroundOk` | 1 |
| `fundoSvg` | `backgroundSvg` | 1 |
| `FUSO_ATE_HORAS` | `TIMEZONE_UNTIL_HOURS` | 1 |
| `GAS_POR_EMISSAO` | `GAS_PER_ISSUANCE` | 1 |
| `GENERICA` | `GENERIC` | 1 |
| `Grande` | `Large` | 1 |
| `grande` | `large` | 2 |
| `gravada` | `saved` | 1 |
| `grupo` | `group` | 1 |
| `guardada` | `saved` | 1 |
| `guardado` | `saved` | 1 |
| `GUARDADO` | `SAVED` | 1 |
| `guardar` | `save` | 1 |
| `havia` | `had` | 1 |
| `hoje` | `today` | 2 |
| `HOSTIL` | `HOSTILE` | 2 |
| `hostis` | `hostile` | 1 |
| `HOSTIS` | `HOSTILES` | 1 |
| `ID_CAMPO` | `ID_FIELD` | 1 |
| `idAjuda` | `idHelp` | 1 |
| `idDoTitulo` | `idOfTitle` | 1 |
| `idErro` | `idError` | 1 |
| `idTitulo` | `idTitle` | 2 |
| `idValido` | `idValid` | 1 |
| `iguais` | `equal` | 2 |
| `igual` | `equal` | 1 |
| `imageBate` | `imageMatches` | 1 |
| `imagem` | `image` | 2 |
| `imagens` | `images` | 2 |
| `inicial` | `initial` | 2 |
| `inicio` | `home` | 1 |
| `INICIO_CBOR` | `CBOR_START` | 1 |
| `integ` | `integration` | 1 |
| `interrompido` | `interrupted` | 1 |
| `INVALIDA` | `INVALID` | 1 |
| `invalido` | `invalid` | 1 |
| `itens` | `items` | 1 |
| `jaEmPortugues` | `alreadyInPortuguese` | 1 |
| `jaMostrou` | `alreadyShown` | 1 |
| `jaNaBlockchain` | `alreadyInBlockchain` | 1 |
| `juntar` | `join` | 2 |
| `LARGURA` | `WIDTH` | 1 |
| `leitor` | `reader` | 5 |
| `Leitura` | `Reading` | 1 |
| `leituraRef` | `readingRef` | 1 |
| `ler` | `read` | 1 |
| `lerCampo` | `readField` | 1 |
| `lerConexao` | `readConnection` | 1 |
| `lerCru` | `readRaw` | 1 |
| `lerEquipe` | `readTeam` | 1 |
| `lerLimitado` | `readLimited` | 1 |
| `lerResultado` | `readResult` | 1 |
| `lerToken` | `readToken` | 1 |
| `levar` | `carry` | 1 |
| `libera` | `releases` | 1 |
| `liberadoNoPainel` | `releasedInPanel` | 1 |
| `limitar` | `limit` | 1 |
| `LIMITE_BYTES` | `LIMIT_BYTES` | 1 |
| `LIMITE_NONCES` | `LIMIT_NONCES` | 1 |
| `LIMITE_TOKENS` | `LIMIT_TOKENS` | 1 |
| `LIMITES` | `LIMITS` | 1 |
| `limpa` | `clean` | 1 |
| `limpar` | `clear` | 1 |
| `limparCarteiraMudou` | `clearWalletChanged` | 1 |
| `limparCid` | `clearCid` | 1 |
| `linha` | `row` | 1 |
| `linhas` | `rows` | 4 |
| `linhaSemSaldo` | `rowWithoutBalance` | 1 |
| `linkExplorador` | `linkExplorer` | 1 |
| `lista` | `list` | 2 |
| `listarTokens` | `listTokens` | 1 |
| `lixo` | `junk` | 1 |
| `mais` | `more` | 2 |
| `mapa` | `map` | 1 |
| `MAPA` | `MAP` | 1 |
| `marcado` | `checked` | 1 |
| `marcados` | `checked` | 1 |
| `melhor` | `best` | 1 |
| `membro` | `member` | 7 |
| `MEMBRO` | `MEMBER` | 2 |
| `membros` | `members` | 5 |
| `mes` | `month` | 1 |
| `mesma` | `same` | 1 |
| `mesmo` | `same` | 1 |
| `meusArquivos` | `myFiles` | 1 |
| `minha` | `my` | 2 |
| `MINHAS` | `MY` | 1 |
| `MODELO` | `TEMPLATE` | 1 |
| `modo` | `mode` | 1 |
| `MODULOS` | `MODULES` | 1 |
| `monta` | `builds` | 1 |
| `montar` | `build` | 5 |
| `montarEmitir` | `buildIssue` | 1 |
| `morta` | `dead` | 1 |
| `mostrar` | `show` | 1 |
| `mostrarCampoArte` | `showFieldArtwork` | 1 |
| `motivo` | `reason` | 11 |
| `MOTIVO` | `REASON` | 1 |
| `MOTIVO_ROTULO` | `REASON_LABEL` | 1 |
| `motivoDoBotao` | `reasonOfButton` | 1 |
| `motivoDoTexto` | `reasonOfText` | 1 |
| `MSG_NAO_ACEITA` | `MSG_NOT_ACCEPTS` | 1 |
| `MSG_PENDENTE` | `MSG_PENDING` | 1 |
| `MSG_RECUSADO` | `MSG_REFUSED` | 1 |
| `MSG_SEM_TRANSFER` | `MSG_WITHOUT_TRANSFER` | 1 |
| `MSG_SOURCIFY_OCUPADO` | `MSG_SOURCIFY_BUSY` | 1 |
| `msgRede` | `msgNetwork` | 1 |
| `mudar` | `change` | 1 |
| `mudarEquipe` | `changeTeam` | 1 |
| `mudou` | `changed` | 1 |
| `mudouPublicando` | `changedPublishing` | 1 |
| `nao` | `not` | 1 |
| `naoEnviado` | `notSent` | 1 |
| `naProva` | `inProof` | 1 |
| `navegar` | `navigate` | 1 |
| `nEmitidos` | `nIssued` | 1 |
| `noEnvio` | `inSubmission` | 2 |
| `nome` | `name` | 21 |
| `nomeDoErro` | `nameOfError` | 1 |
| `nomeRede` | `nameNetwork` | 1 |
| `NOMES` | `NAMES` | 1 |
| `normalizarParaChecagem` | `normalizeForCheck` | 1 |
| `notificar` | `notify` | 1 |
| `novo` | `newValue` | 2 |
| `novos` | `newValue` | 1 |
| `ocupado` | `busy` | 3 |
| `olho` | `eye` | 1 |
| `onContrato` | `onContract` | 4 |
| `onLiberado` | `onReleased` | 6 |
| `onMudar` | `onChange` | 1 |
| `onSelecionar` | `onSelect` | 2 |
| `opaco` | `opaque` | 1 |
| `opcional` | `optional` | 1 |
| `OpcoesCarteira` | `WalletOptions` | 1 |
| `ordem` | `order` | 1 |
| `origem` | `origin` | 1 |
| `outra` | `other` | 2 |
| `OUTRA` | `OTHER` | 1 |
| `outro` | `other` | 2 |
| `OUTRO` | `OTHER` | 2 |
| `OUTRO_CID` | `OTHER_CID` | 1 |
| `outroCid` | `otherCid` | 1 |
| `outroContrato` | `otherContract` | 1 |
| `Ouvinte` | `Listener` | 1 |
| `ouvintes` | `listeners` | 2 |
| `ouvintesSinal` | `listenersSignal` | 1 |
| `padrao` | `defaults` | 2 |
| `PADROES_DADO_PESSOAL` | `PATTERNS_DATA_PERSONAL` | 1 |
| `Pai` | `Parent` | 1 |
| `Painel` | `Panel` | 1 |
| `painel` | `panel` | 1 |
| `PALAVRAS_BARRADAS` | `WORDS_BANNED` | 1 |
| `parar` | `stop` | 1 |
| `parcial` | `partial` | 3 |
| `partes` | `parts` | 1 |
| `passo` | `step` | 5 |
| `pedido` | `request` | 3 |
| `pedidos` | `requests` | 1 |
| `pendente` | `pending` | 1 |
| `pessoal` | `personal` | 1 |
| `pessoalNaDescricao` | `personalInDescription` | 1 |
| `PINATA_ERRO_POR_STATUS` | `PINATA_ERROR_BY_STATUS` | 1 |
| `PINATA_ORCAMENTO_MS` | `PINATA_BUDGET_MS` | 1 |
| `PNG_ASSINATURA` | `PNG_SIGNATURE` | 1 |
| `PNG_INICIO` | `PNG_START` | 1 |
| `podeAdicionar` | `canAdd` | 1 |
| `podeCaixa` | `canCheckbox` | 1 |
| `podeEmitir` | `canIssue` | 1 |
| `porCaixa` | `byCheckbox` | 4 |
| `posicao` | `position` | 2 |
| `POSICAO_SOLC` | `POSITION_SOLC` | 1 |
| `precisa` | `needs` | 7 |
| `precoGas` | `priceGas` | 1 |
| `PREFIXO` | `PREFIX` | 1 |
| `PREFIXO_CADEIA` | `PREFIX_CHAIN` | 1 |
| `preparando` | `preparing` | 1 |
| `preparar` | `prepare` | 1 |
| `presentes` | `present` | 1 |
| `previa` | `preview` | 2 |
| `previaNoEnvio` | `previewInSubmission` | 1 |
| `primeiro` | `first` | 2 |
| `primeirosBytes` | `firstBytes` | 1 |
| `principais` | `main` | 5 |
| `progresso` | `progress` | 3 |
| `proibido` | `forbidden` | 1 |
| `proibidos` | `forbidden` | 1 |
| `promptEmitir` | `promptIssue` | 1 |
| `provedor` | `provider` | 4 |
| `provedorAtual` | `providerCurrent` | 1 |
| `provedorFalso` | `providerFake` | 1 |
| `provedorOriginal` | `providerOriginal` | 1 |
| `Proximo` | `Next` | 1 |
| `proximo` | `next` | 1 |
| `proximoPasso` | `nextStep` | 1 |
| `pubAlcanca` | `pubReaches` | 1 |
| `publica` | `isPublicPage (App.tsx) / publicLinks (testes)` | 1 |
| `publicado` | `published` | 1 |
| `publicando` | `publishing` | 1 |
| `publicar` | `publish` | 3 |
| `publicas` | `publicLinks` | 2 |
| `pubMetodos` | `pubMethods` | 1 |
| `pulado` | `skipped` | 2 |
| `QUALIDADES` | `QUALITIES` | 1 |
| `quantos` | `count` | 1 |
| `RAIZ` | `ROOT` | 1 |
| `recarregar` | `reload` | 1 |
| `recibo` | `receipt` | 2 |
| `reconhecido` | `recognized` | 2 |
| `recuperados` | `recovered` | 1 |
| `recuperarContratos` | `recoverContract` | 1 |
| `recusa` | `refusal` | 3 |
| `recusado` | `refused` | 1 |
| `recusouNoContrato` | `refusedInContract` | 1 |
| `rede` | `network` | 6 |
| `REDE` | `NETWORK` | 2 |
| `REDE_ERRADA` | `NETWORK_WRONG` | 1 |
| `redeAlcanca` | `networkReaches` | 1 |
| `REDES_PERMITIDAS` | `NETWORKS_ALLOWED` | 1 |
| `redesenharMock` | `redrawMock` | 1 |
| `REFERENCIA` | `REFERENCE` | 1 |
| `regra` | `rule` | 3 |
| `rejeitar` | `reject` | 2 |
| `relogio` | `clock` | 1 |
| `removerCarteira` | `removeWallet` | 1 |
| `resolvido` | `resolved` | 1 |
| `respondeu` | `replied` | 1 |
| `resposta` | `response` | 5 |
| `respostaAntiga` | `responseOld` | 1 |
| `respostas` | `responses` | 2 |
| `resto` | `rest` | 2 |
| `resultados` | `results` | 2 |
| `resumo` | `summary` | 3 |
| `retomar` | `resume` | 4 |
| `reversao` | `reversal` | 1 |
| `reverteu` | `reverted` | 2 |
| `rodada` | `round` | 1 |
| `rodadaSaldo` | `roundBalance` | 1 |
| `rodar` | `run` | 1 |
| `ROLAGEM` | `SCROLL` | 1 |
| `rota` | `route` | 13 |
| `rotulo` | `label` | 19 |
| `ROTULO` | `LABEL` | 1 |
| `ROTULO_TRANSFERIVEL` | `LABEL_TRANSFERABLE` | 1 |
| `rotuloContinuar` | `labelContinue` | 1 |
| `rotuloReservado` | `labelReserved` | 1 |
| `ROTULOS_RESERVADOS` | `LABELS_RESERVED` | 1 |
| `ruins` | `bad` | 1 |
| `saida` | `output` | 1 |
| `saldo` | `balance` | 5 |
| `selecionado` | `selected` | 3 |
| `seletor` | `selector` | 1 |
| `Selo` | `Badge` | 1 |
| `seloEmbed` | `badgeEmbed` | 1 |
| `seloFora` | `badgeOutside` | 1 |
| `semChecksum` | `withoutChecksum` | 1 |
| `semFalta` | `withoutMissing` | 1 |
| `semSaldo` | `withoutBalance` | 1 |
| `semSolc` | `withoutSolc` | 1 |
| `semVazar` | `withoutLeak` | 1 |
| `sessao` | `session` | 7 |
| `sessaoGravada` | `sessionSaved` | 1 |
| `sessaoPresente` | `sessionPresent` | 1 |
| `setAberto` | `setOpen` | 1 |
| `setAchado` | `setFinding` | 1 |
| `setArte` | `setArtwork` | 2 |
| `setArteDuvida` | `setArtworkDoubt` | 1 |
| `setAviso` | `setNotice` | 3 |
| `setCaixa` | `setCheckbox` | 3 |
| `setCampos` | `setFields` | 1 |
| `setCidArte` | `setCidArtwork` | 2 |
| `setCodigo` | `setCode` | 1 |
| `setConectado` | `setConnected` | 1 |
| `setConferindo` | `setVerifying` | 1 |
| `setContrato` | `setContract` | 1 |
| `setContratos` | `setContract` | 1 |
| `setCopiado` | `setCopied` | 2 |
| `setCusto` | `setCost` | 2 |
| `setCustoFalhou` | `setCostFailed` | 1 |
| `setDescricao` | `setDescription` | 1 |
| `setEnviando` | `setSending` | 3 |
| `setEquipe` | `setTeam` | 1 |
| `setErro` | `setError` | 3 |
| `setErroArte` | `setErrorArtwork` | 1 |
| `setEstado` | `setState` | 2 |
| `setEstranho` | `setStrange` | 1 |
| `setFalhou` | `setFailed` | 1 |
| `setGuardada` | `setSaved` | 1 |
| `setJaMostrou` | `setAlreadyShown` | 1 |
| `setLimpa` | `setClean` | 1 |
| `setModo` | `setMode` | 1 |
| `setOcupado` | `setBusy` | 2 |
| `setOutro` | `setOther` | 1 |
| `setPreparando` | `setPreparing` | 1 |
| `setResposta` | `setResponse` | 1 |
| `setRodada` | `setRound` | 1 |
| `setRodadaSaldo` | `setRoundBalance` | 1 |
| `setSaldo` | `setBalance` | 1 |
| `setSelecionado` | `setSelected` | 1 |
| `setTentativa` | `setAttempt` | 3 |
| `setTexto` | `setText` | 1 |
| `setVerificando` | `setVerifying` | 1 |
| `setVersaoArte` | `setVersionArtwork` | 1 |
| `simularCaixa` | `simulateCheckbox` | 1 |
| `simularRpc` | `simulateRpc` | 2 |
| `sinalizar` | `flag` | 1 |
| `Situacao` | `Status` | 1 |
| `SITUACAO_DESCONHECIDA` | `STATUS_UNKNOWN` | 1 |
| `SO_TELA` | `ONLY_SCREEN` | 1 |
| `SOLC_VERSAO` | `SOLC_VERSION` | 1 |
| `solta` | `drops` | 2 |
| `soltar` | `drop` | 7 |
| `solto` | `dropped` | 1 |
| `soMemoria` | `onlyMemory` | 1 |
| `subirAnvil` | `startAnvil` | 1 |
| `substituta` | `substitute` | 1 |
| `SUCESSO` | `SUCCESS` | 1 |
| `svgDaPrevia` | `svgOfPreview` | 1 |
| `tabela` | `table` | 2 |
| `tamanho` | `size` | 2 |
| `TAMANHO_CBOR` | `SIZE_CBOR` | 1 |
| `tamanhoNaHora` | `sizeInHour` | 1 |
| `TAMANHOS` | `SIZES` | 1 |
| `tamanhos` | `sizes` | 1 |
| `temAnvil` | `hasAnvil` | 1 |
| `temCodigo` | `hasCode` | 1 |
| `tenta` | `tries` | 1 |
| `tentar` | `retry` | 1 |
| `tentativa` | `attempt` | 3 |
| `terminar` | `finish` | 2 |
| `termo` | `term` | 2 |
| `TERMOS` | `TERMS` | 1 |
| `texto` | `text` | 23 |
| `textos` | `texts` | 2 |
| `TEXTOS` | `TEXTS` | 1 |
| `textoSvg` | `textSvg` | 2 |
| `tipo` | `type` | 11 |
| `tipos` | `types` | 1 |
| `titulo` | `title` | 16 |
| `TITULO` | `TITLE` | 1 |
| `tituloCampo` | `titleField` | 1 |
| `todo` | `all` | 1 |
| `todos` | `all` | 2 |
| `trava` | `lock` | 4 |
| `TRAVA_CONFERINDO` | `LOCK_VERIFYING` | 1 |
| `TRAVA_CONFIRMAR` | `LOCK_CONFIRM` | 1 |
| `TRAVA_NAO_CONFIRMOU` | `LOCK_NOT_CONFIRMED` | 1 |
| `TRAVA_SEM_ARTE` | `LOCK_WITHOUT_ARTWORK` | 1 |
| `travaConferencia` | `lockVerification` | 1 |
| `travado` | `locked` | 1 |
| `travados` | `locked` | 1 |
| `TRECHO` | `SNIPPET` | 1 |
| `trecho` | `snippet` | 1 |
| `trechoIframe` | `snippetIframe` | 1 |
| `trocado` | `swapped` | 1 |
| `trocaPendente` | `swapPending` | 1 |
| `trocou` | `swapped` | 1 |
| `txPublicar` | `txPublish` | 1 |
| `URI_VALIDA` | `URI_VALID` | 1 |
| `uriPadrao` | `uriDefault` | 2 |
| `urlCanonica` | `urlCanonical` | 1 |
| `urlUnica` | `urlUnique` | 1 |
| `usados` | `used` | 1 |
| `usarCarteiraMudou` | `useWalletChanged` | 1 |
| `usarCarteiraViva` | `useWalletLive` | 1 |
| `usarConferenciaAoEntrar` | `useVerificationOnEnter` | 1 |
| `usarEstadoCadeia` | `useChainState` | 1 |
| `usarSessao` | `useSession` | 1 |
| `useCarteiraMudou` | `useWalletChanged` | 1 |
| `useCarteiraViva` | `useWalletLive` | 1 |
| `useConferenciaAoEntrar` | `useVerificationOnEnter` | 1 |
| `useEstadoCadeia` | `useChainState` | 1 |
| `useSessao` | `useSession` | 1 |
| `valida` | `valid` | 1 |
| `validarCampo` | `validateField` | 1 |
| `validarEnderecos` | `validateAddresses` | 1 |
| `validarOk` | `validateOk` | 1 |
| `valido` | `valid` | 3 |
| `validos` | `valid` | 1 |
| `valor` | `value` | 9 |
| `variante` | `variant` | 1 |
| `VAZIA` | `EMPTY` | 1 |
| `vazio` | `empty` | 1 |
| `Ver` | `See` | 1 |
| `verificando` | `verifying` | 1 |
| `verificandoRef` | `verifyingRef` | 1 |
| `verificar` | `verify` | 1 |
| `verificarSourcify` | `verifySourcify` | 1 |
| `versao` | `version` | 1 |
| `versaoArte` | `versionArtwork` | 1 |
| `VERSOES` | `VERSIONS` | 1 |
| `vez` | `time` | 2 |
| `vistos` | `seen` | 3 |
| `vivo` | `live` | 9 |
| `Vivo` | `Live` | 2 |
