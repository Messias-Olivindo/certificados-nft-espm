import type { EstadoAssistente } from '../assistente/estado';

// Mesmo contrato de props do stub do T-00; o T-03 passa estado e atualizar.
export interface PropsTela {
  estado: EstadoAssistente;
  atualizar: (p: Partial<EstadoAssistente>) => void;
}
