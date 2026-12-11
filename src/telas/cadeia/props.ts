import type { EstadoAssistente } from './estado';

// Mesmo contrato de props do stub do T-00; o T-03 passa estado e atualizar.
export interface PropsTela {
  estado: EstadoAssistente;
  atualizar: (p: Partial<EstadoAssistente>) => void;
  // Só TelaEmitir: texto do motivo enquanto a conferência dos códigos no IPFS não liberou (módulo Emitir).
  // Com texto, o botão de emitir e o "tentar de novo" ficam travados, mesmo que a Sessão diga conferida=true.
  travaConferencia?: string;
}
