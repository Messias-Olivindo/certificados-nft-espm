import type { Connection, Address, MetadataForm, IssuanceResult } from '../../contracts/types';

// Formato de estado que as telas de src/screens/chain/ recebem em props (contracts/routes.md).
// Quem o monta é usarEstadoCadeia (src/screens/inicio/), derivado da Sessao. O campo `form` não é mais usado.
export interface AssistantState {
  conexao?: Connection;
  form?: MetadataForm;
  cidArte?: string;
  cidJson?: string;
  contrato?: Address;
  resultados: IssuanceResult[];
}
