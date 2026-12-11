import { useSyncExternalStore } from 'react';
import type { Sessao } from '../contracts/sessao';
import { assinar, gravar, lerSessao } from './armazenamento';

// Todos os componentes enxergam a mesma sessão; `gravar` tem identidade estável.
function useSessao(): [Sessao, (parcial: Partial<Sessao>) => void] {
  return [useSyncExternalStore(assinar, lerSessao, lerSessao), gravar];
}

// O eslint de hooks só reconhece "use" + maiúscula; o nome do contrato (src/contracts/sessao.ts) é este alias.
export const usarSessao = useSessao;
