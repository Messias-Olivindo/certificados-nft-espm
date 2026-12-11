import type { Campo, Fundo } from '../../contracts/certificado';
import { montarSvg } from '../../certificado';

export type ResultadoPrevia = { svg: string } | { erro: string };

// montarSvg LANÇA se a arte não for PNG/JPEG válido: a tela mostra o aviso em vez de quebrar.
// shortcut: refaz o SVG inteiro a cada mudança (a arte de até 1 MB entra de novo); se pesar ao arrastar, atualizar só ao soltar.
export function montarPrevia(fundo: Fundo, campos: Campo[]): ResultadoPrevia {
  try {
    return { svg: montarSvg(fundo, campos) };
  } catch (e) {
    return { erro: e instanceof Error && e.message ? e.message : 'Não consegui montar a prévia.' };
  }
}
