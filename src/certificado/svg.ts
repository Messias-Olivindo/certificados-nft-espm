// O mesmo desenho na prévia (navegador) e no arquivo final (função). Nenhum valor do pedido entra em atributo:
// texto só dentro de <text>, escapado; números e cores saem de conta nossa ou de tabela fixa; o href da arte é refeito dos bytes.
import type { Campo, Fundo } from '../contracts/certificado';
import { decodificarEstrito, mimeDaAssinatura } from './arte.ts';
import { CORES, TAMANHOS } from './regras.ts';

const L = 1600;
const A = 1131;

// Caracteres que o XML 1.0 não aceita nem escapados: controles, FFFE/FFFF e surrogates soltos.
// eslint-disable-next-line no-control-regex -- remover os controles é exatamente o objetivo
const FORA_DO_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENTIDADES: ReadonlyMap<string, string> = new Map([
  ['&', '&amp;'], ['<', '&lt;'], ['>', '&gt;'], ['"', '&quot;'], ["'", '&apos;'],
]);

export function escaparXml(texto: string): string {
  return texto.replace(FORA_DO_XML, '').replace(/[&<>"']/g, (c) => ENTIDADES.get(c) ?? '');
}

// Modelo pronto na paleta de contracts/ui.md: só formas.
const MODELO = [
  `<rect width="${L}" height="${A}" fill="#F7F5F0"/>`,
  `<rect x="40" y="40" width="1520" height="1051" fill="none" stroke="#0B2545" stroke-width="10"/>`,
  `<rect x="66" y="66" width="1468" height="999" fill="none" stroke="#13315C" stroke-width="2"/>`,
  `<rect x="700" y="66" width="200" height="12" fill="#1A5FD0"/>`,
  `<line x1="300" y1="940" x2="1300" y2="940" stroke="#D9DEE7" stroke-width="2"/>`,
  `<circle cx="800" cy="1010" r="22" fill="none" stroke="#1A5FD0" stroke-width="4"/>`,
].join('');

function fundoSvg(fundo: Fundo): string {
  if (fundo.tipo !== 'arte') return MODELO;
  const binario = decodificarEstrito(fundo.base64); // a mesma checagem do lerArte: nunca perde bytes em silêncio
  const mime = binario === null ? null : mimeDaAssinatura(binario);
  if (binario === null || mime === null) throw new Error('A arte não é um PNG ou JPG válido (base64 inválido).');
  return `<image href="data:${mime};base64,${btoa(binario)}" x="0" y="0" width="${L}" height="${A}" preserveAspectRatio="xMidYMid slice"/>`;
}

// Número finito 0-100 vira coordenada; qualquer outra coisa vira o centro (50).
function coordenada(v: unknown, total: number): string {
  const pct = typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 50;
  return ((pct / 100) * total).toFixed(2);
}

function textoSvg(c: Campo): string {
  const tamanho = TAMANHOS.get(c.tamanho) ?? 56;
  const cor = CORES.get(c.cor) ?? '#0B2545';
  return `<text x="${coordenada(c.x, L)}" y="${coordenada(c.y, A)}" font-size="${tamanho}" fill="${cor}" text-anchor="middle" dominant-baseline="central">${escaparXml(c.valor)}</text>`;
}

// LANÇA Error (mensagem em português) se fundo.tipo === 'arte' e a arte não for base64 canônico de PNG/JPEG:
// nunca cai para o modelo em silêncio. A prévia da T-09 deve capturar; a função (api/ipfs.ts) já barra antes com lerArte.
export function montarSvg(fundo: Fundo, campos: Campo[]): string {
  const textos = campos.filter((c) => c.naImagem === true).map(textoSvg).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}">`
    + fundoSvg(fundo)
    + `<g font-family="system-ui, Arial, sans-serif">${textos}</g></svg>`;
}
