import { criarCadeia, type CadeiaReal } from './cadeia';
import { REDE } from './rede';

// CadeiaReal = Cadeia + ultimoErroSourcify() (motivo legível quando verificarSourcify devolve 'falhou').
export const cadeia: CadeiaReal = criarCadeia(REDE);
