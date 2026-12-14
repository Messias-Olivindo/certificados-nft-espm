import type { AssistantState } from './state';

// Mesmo contrato de props do stub do T-00; o T-03 passa estado e atualizar.
export interface ScreenProps {
  state: AssistantState;
  update: (p: Partial<AssistantState>) => void;
  // Só TelaEmitir: texto do motivo enquanto a conferência dos códigos no IPFS não liberou (módulo Emitir).
  // Com texto, o botão de emitir e o "tentar de novo" ficam travados, mesmo que a Sessão diga conferida=true.
  lockVerification?: string;
}
