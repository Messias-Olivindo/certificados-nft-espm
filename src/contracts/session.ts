// M1: estado compartilhado entre os módulos. Guardado em localStorage (nada aqui é segredo; M1b-11). EstadoAssistente (src/screens/assistente/estado.ts) continua existindo até o T-10 migrar.
import type { Connection, Address, IssuanceResult } from './types';
import type { Field } from './certificate';
export interface Session {
  conexao?: Connection;
  arte?: { cidArte: string; cidJson: string; origem: 'gerada' | 'colada'; conferida: boolean };
  campos?: Field[];
  contrato?: Address;
  resultados: IssuanceResult[];
}
// usarSessao(): [Sessao, (parcial: Partial<Sessao>) => void]  em src/session/
// Regra M1-1 (Revisor): conferida=true NUNCA dispensa a conferência no módulo Emitir; Emitir confere sempre.
