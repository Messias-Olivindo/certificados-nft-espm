import type { Cadeia } from '../contracts/tipos';
import { criarCadeia } from './cadeia';
import { REDE } from './rede';

export const cadeia: Cadeia = criarCadeia(REDE);
