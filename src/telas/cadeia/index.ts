// Stubs do T-00; o T-04 troca. Em .ts (caminho fixo de contracts/rotas.md), por isso createElement em vez de JSX.
import { createElement } from 'react';
import type { EstadoAssistente } from '../assistente/estado';

export interface PropsTela {
  estado: EstadoAssistente;
  atualizar: (p: Partial<EstadoAssistente>) => void;
}

export const TelaPublicar: (p: PropsTela) => ReturnType<typeof createElement> = () => createElement('h2', null, 'Publicar');
export const TelaEmitir: (p: PropsTela) => ReturnType<typeof createElement> = () => createElement('h2', null, 'Emitir');
export const TelaProva: (p: PropsTela) => ReturnType<typeof createElement> = () => createElement('h2', null, 'Prova');
