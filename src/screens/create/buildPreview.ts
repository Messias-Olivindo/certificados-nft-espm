import type { Field, Background } from '../../contracts/certificate';
import { buildSvg } from '../../certificate';

export type PreviewResult = { svg: string } | { erro: string };

// montarSvg LANÇA se a arte não for PNG/JPEG válido: a tela mostra o aviso em vez de quebrar.
// shortcut: refaz o SVG inteiro a cada mudança (a arte de até 1 MB entra de novo); se pesar ao arrastar, atualizar só ao soltar.
export function buildPreview(background: Background, fields: Field[]): PreviewResult {
  try {
    return { svg: buildSvg(background, fields) };
  } catch (e) {
    return { erro: e instanceof Error && e.message ? e.message : 'Não consegui montar a prévia.' };
  }
}
