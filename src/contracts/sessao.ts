// M1: estado compartilhado entre os módulos. Guardado em localStorage (nada aqui é segredo; M1b-11). EstadoAssistente (src/telas/assistente/estado.ts) continua existindo até o T-10 migrar.
import type { Conexao, Endereco, ResultadoEmissao } from './tipos';
import type { Campo } from './certificado';
export interface Sessao {
  conexao?: Conexao;
  arte?: { cidArte: string; cidJson: string; origem: 'gerada' | 'colada'; conferida: boolean };
  campos?: Campo[];
  contrato?: Endereco;
  resultados: ResultadoEmissao[];
}
// usarSessao(): [Sessao, (parcial: Partial<Sessao>) => void]  em src/sessao/
// Regra M1-1 (Revisor): conferida=true NUNCA dispensa a conferência no módulo Emitir; Emitir confere sempre.
