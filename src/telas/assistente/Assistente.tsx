import { TelaEmitir, TelaProva, TelaPublicar } from '../cadeia';

// Stub do T-00; o T-03 troca. Os 3 componentes provam a ligação com src/telas/cadeia.
export function Assistente() {
  return (
    <main>
      <h1>Assistente</h1>
      <TelaPublicar />
      <TelaEmitir />
      <TelaProva />
    </main>
  );
}
