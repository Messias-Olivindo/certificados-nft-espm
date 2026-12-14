# Rotas (SPA estática, rewrite no vercel.json)
| rota | tela | dono |
|---|---|---|
| `/` | assistente, telas 1-5 (passos com "já tenho os CIDs" e "já tenho contrato") | T-03 (1-2 + passos), T-04 (3-5) |
| `/integracao` | tela 7 · prompt | T-06 |
| `/c/:contrato/:id` | tela 6 · página pública; `?embed=1` = modo compacto para iframe | T-05 |
| `/version.json` | `{ "sha": "<git sha>" }` gerado no build | T-00 |

Componentes com caminho fixo (o T-00 cria stubs; cada tarefa troca o seu):
- `src/screens/assistente/Assistente.tsx` (T-03) importa `TelaPublicar`, `TelaEmitir`, `TelaProva` de `src/screens/chain/index.ts` (T-04)
- `src/screens/public/PublicPage.tsx` (T-05)
- `src/screens/integration/Integration.tsx` (T-06)
- `src/chain/index.ts` exporta `cadeia: Cadeia` (T-00 = mock de `contracts/mock.ts`; T-02 troca pelo real)
- `src/chain/network.ts` exporta `NETWORKS_ALLOWED: Network[]` e `NETWORK = NETWORKS_ALLOWED[0]` (T-00 = stub com a entrada Sepolia; T-02 completa). Telas leem rede, explorador e faucet daqui, nunca de valor escrito à mão.
Estado compartilhado do assistente (equipe, conta, cidArte, cidJson, contrato, membros): `src/screens/assistente/estado.ts` (T-03), com a interface `EstadoAssistente` abaixo, exportada para T-04:
`{ conexao?: Conexao; form?: FormMetadado; cidArte?: string; cidJson?: string; contrato?: Endereco; resultados: ResultadoEmissao[] }`
