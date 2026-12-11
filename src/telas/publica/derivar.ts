import { caminhoIpfs, juntar } from './buscarJson';

export const SITE = 'https://certificados-espm.vercel.app';

export const contratoValido = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s);
// uint256: decimal sem zero à esquerda, até 2^256-1 (acima disso a cadeia nem deveria ser chamada).
export const idValido = (s: string) => /^(0|[1-9][0-9]{0,77})$/.test(s) && BigInt(s) <= (1n << 256n) - 1n;

export const urlCanonica = (contrato: string, id: string) => `${SITE}/c/${contrato}/${id}`;
// Altura máxima da arte no embed (px) e altura do iframe copiado: o cartão inteiro cabe sem rolar por dentro.
export const ARTE_EMBED_MAX = 200;
// Medido (Chromium, 420 px): 426 px com título de 1 linha, 462 com 2 linhas; +40 de folga = 502, arredondado para 510.
export const ALTURA_EMBED = 510;
export const trechoIframe = (contrato: string, id: string) =>
  `<iframe src="${urlCanonica(contrato, id)}?embed=1" width="420" height="${ALTURA_EMBED}" style="border:0" title="Certificado"></iframe>`;

export const abreviar = (e: string) => (e.length > 12 ? `${e.slice(0, 6)}…${e.slice(-4)}` : e);

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);
// Só o valor do atributo aceita número/booleano (ex.: Ano 2026), comum em metadado; NaN/Infinity não. name/description seguem só string.
const valor = (v: unknown) =>
  typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) ? String(v).slice(0, 200) : texto(v, 200);

export interface Visao {
  name?: string; description?: string; image?: string;
  attributes: { trait_type: string; value: string }[];
}

// Metadado vem da internet: só texto (string, número, booleano), tamanhos cortados, o resto é ignorado.
export function normalizar(json: unknown): Visao {
  const o = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>;
  const attrs = Array.isArray(o.attributes) ? o.attributes : [];
  const attributes: Visao['attributes'] = [];
  for (const a of attrs) {
    const r = (typeof a === 'object' && a !== null ? a : {}) as Record<string, unknown>;
    const t = texto(r.trait_type, 200), v = valor(r.value);
    if (t !== undefined && v !== undefined) attributes.push({ trait_type: t, value: v });
  }
  return { name: texto(o.name, 120), description: texto(o.description, 2000), image: typeof o.image === 'string' ? o.image : undefined, attributes };
}

export type Imagem =
  | { tipo: 'ipfs'; srcs: string[] }
  | { tipo: 'fora'; url: string }
  | { tipo: 'sem-gateway' }
  | { tipo: 'nenhuma' };

// Só `ipfs://` vira src, e sempre sobre os gateways da lista (um por tentativa); o resto aparece como texto.
export function decidirImagem(image: string | undefined, gateways: string[]): Imagem {
  if (!image) return { tipo: 'nenhuma' };
  const c = caminhoIpfs(image);
  if (c === null) return { tipo: 'fora', url: image.slice(0, 500) };
  if (gateways.length === 0) return { tipo: 'sem-gateway' };
  return { tipo: 'ipfs', srcs: gateways.map(g => juntar(g, c)) };
}
