// O mesmo desenho na prévia (navegador) e no arquivo final (função). Nenhum valor do pedido entra em atributo:
// texto só dentro de <text>, escapado; números e cores saem de conta nossa ou de tabela fixa; o href da arte é refeito dos bytes.
import type { Field, Background } from '../contracts/certificate';
import { decodeStrict, mimeOfSignature } from './artwork.ts';
import { COLORS, SIZES } from './rules.ts';

const L = 1600;
const A = 1131;

// Caracteres que o XML 1.0 não aceita nem escapados: controles, FFFE/FFFF e surrogates soltos.
// eslint-disable-next-line no-control-regex -- remover os controles é exatamente o objetivo
const OUTSIDE_OF_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENTITIES: ReadonlyMap<string, string> = new Map([
  ['&', '&amp;'], ['<', '&lt;'], ['>', '&gt;'], ['"', '&quot;'], ["'", '&apos;'],
]);

export function escapeXml(text: string): string {
  return text.replace(OUTSIDE_OF_XML, '').replace(/[&<>"']/g, (c) => ENTITIES.get(c) ?? '');
}

// Modelo pronto na paleta de contracts/ui.md: só formas.
const TEMPLATE = [
  `<rect width="${L}" height="${A}" fill="#F7F5F0"/>`,
  `<rect x="40" y="40" width="1520" height="1051" fill="none" stroke="#0B2545" stroke-width="10"/>`,
  `<rect x="66" y="66" width="1468" height="999" fill="none" stroke="#13315C" stroke-width="2"/>`,
  `<rect x="700" y="66" width="200" height="12" fill="#1A5FD0"/>`,
  `<line x1="300" y1="940" x2="1300" y2="940" stroke="#D9DEE7" stroke-width="2"/>`,
  `<circle cx="800" cy="1010" r="22" fill="none" stroke="#1A5FD0" stroke-width="4"/>`,
].join('');

function backgroundSvg(background: Background): string {
  if (background.tipo !== 'arte') return TEMPLATE;
  const binary = decodeStrict(background.base64); // a mesma checagem do lerArte: nunca perde bytes em silêncio
  const mime = binary === null ? null : mimeOfSignature(binary);
  if (binary === null || mime === null) throw new Error('A arte não é um PNG ou JPG válido (base64 inválido).');
  return `<image href="data:${mime};base64,${btoa(binary)}" x="0" y="0" width="${L}" height="${A}" preserveAspectRatio="xMidYMid slice"/>`;
}

// Número finito 0-100 vira coordenada; qualquer outra coisa vira o centro (50).
function coordinate(v: unknown, total: number): string {
  const pct = typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 50;
  return ((pct / 100) * total).toFixed(2);
}

function textSvg(c: Field): string {
  const size = SIZES.get(c.tamanho) ?? 56;
  const color = COLORS.get(c.cor) ?? '#0B2545';
  return `<text x="${coordinate(c.x, L)}" y="${coordinate(c.y, A)}" font-size="${size}" fill="${color}" text-anchor="middle" dominant-baseline="central">${escapeXml(c.valor)}</text>`;
}

// LANÇA Error (mensagem em português) se fundo.tipo === 'arte' e a arte não for base64 canônico de PNG/JPEG:
// nunca cai para o modelo em silêncio. A prévia da T-09 deve capturar; a função (api/ipfs.ts) já barra antes com lerArte.
export function buildSvg(background: Background, fields: Field[]): string {
  const texts = fields.filter((c) => c.naImagem === true).map(textSvg).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}">`
    + backgroundSvg(background)
    + `<g font-family="system-ui, Arial, sans-serif">${texts}</g></svg>`;
}
