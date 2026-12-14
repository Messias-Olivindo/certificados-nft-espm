import { createChain, type RealChain } from './chain';
import { NETWORK } from './network';

// CadeiaReal = Cadeia + ultimoErroSourcify() (motivo legível quando verificarSourcify devolve 'falhou').
export const chain: RealChain = createChain(NETWORK);
