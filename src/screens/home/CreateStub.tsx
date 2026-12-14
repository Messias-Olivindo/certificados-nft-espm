import { Module } from '../../ui/Module';
import { MODULES } from './modules';

// O T-09 troca esta linha pelo módulo de verdade.
export function CreateStub() {
  const { title, does, needs } = MODULES.criar;
  return <Module title={title} does={does} needs={needs}><p>Esta parte chega em breve.</p></Module>;
}
