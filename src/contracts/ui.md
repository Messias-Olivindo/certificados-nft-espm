# M1 · interface (contrato entre as tarefas de tela)
Paleta (dele: azul + off-white; contraste medido sobre o fundo, fórmula WCAG):
`--fundo #F7F5F0` · `--texto #0B2545` (14,1:1) · `--azul #13315C` (11,9:1) · `--destaque #1A5FD0` (5,4:1) · `--borda #D9DEE7` · `--erro #9B1C1C` · `--ok #146C43`. Fonte: system-ui. Corpo ≥ 16 px. Largura útil até 1200 px.
Componentes em `src/ui/` (T-08), usados por todas as telas: `Button` (variante principal|secundario; principal = 1 por tela), `Card`, `Field` (rótulo + ajuda + erro), `Notice` (info|erro|ok, com "próximo passo"), `AjudaTermo` ("o que é isso?" para CID, contrato, Sepolia, MetaMask), `PainelSessao` (lateral: carteira, contrato, arte), `Modulo` (moldura de página de módulo: título, o que faz, o que precisa).
Rotas: `/` início (painel de 5 módulos) · `/criar` · `/publicar` · `/emitir` · `/prova` · `/c/:contrato/:id` · `/integracao`. Cada módulo abre sozinho; o que faltar ele pede no próprio módulo (ex.: conectar a carteira dentro de Publicar).
Palavras: "Arte e informações" (não "metadado"); "código do arquivo (CID)" só no kit e no "já tenho os CIDs" (escondido em Emitir); "Publicar meu contrato"; "Entregar aos membros".
