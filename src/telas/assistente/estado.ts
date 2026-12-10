import type { Conexao, Endereco, FormMetadado, ResultadoEmissao } from '../../contracts/tipos';

// Estado compartilhado do assistente (contracts/rotas.md); o T-03 é dono.
export interface EstadoAssistente {
  conexao?: Conexao;
  form?: FormMetadado;
  cidArte?: string;
  cidJson?: string;
  contrato?: Endereco;
  resultados: ResultadoEmissao[];
}
