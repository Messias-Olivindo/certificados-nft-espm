import { Modulo } from '../../ui/Modulo';
import { MODULOS } from './modulos';

// O T-09 troca esta linha pelo módulo de verdade.
export function CriarStub() {
  const { titulo, faz, precisa } = MODULOS.criar;
  return <Modulo titulo={titulo} faz={faz} precisa={precisa}><p>Esta parte chega em breve.</p></Modulo>;
}
