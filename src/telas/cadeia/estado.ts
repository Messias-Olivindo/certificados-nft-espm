import type { Conexao, Endereco, FormMetadado, ResultadoEmissao } from '../../contracts/tipos';

// Formato de estado que as telas de src/telas/cadeia/ recebem em props (contracts/rotas.md).
// Quem o monta é usarEstadoCadeia (src/telas/inicio/), derivado da Sessao. O campo `form` não é mais usado.
export interface EstadoAssistente {
  conexao?: Conexao;
  form?: FormMetadado;
  cidArte?: string;
  cidJson?: string;
  contrato?: Endereco;
  resultados: ResultadoEmissao[];
}
