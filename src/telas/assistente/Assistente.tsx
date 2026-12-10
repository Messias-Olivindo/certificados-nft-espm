import { useState } from 'react';
import { TelaEmitir, TelaProva, TelaPublicar } from '../cadeia';
import type { EstadoAssistente } from './estado';

// Stub do T-00; o T-03 troca. Os 3 componentes provam a ligação com src/telas/cadeia.
export function Assistente() {
  const [estado, setEstado] = useState<EstadoAssistente>({ resultados: [] });
  const atualizar = (p: Partial<EstadoAssistente>) => setEstado((e) => ({ ...e, ...p }));
  return (
    <main>
      <h1>Assistente</h1>
      <TelaPublicar estado={estado} atualizar={atualizar} />
      <TelaEmitir estado={estado} atualizar={atualizar} />
      <TelaProva estado={estado} atualizar={atualizar} />
    </main>
  );
}
