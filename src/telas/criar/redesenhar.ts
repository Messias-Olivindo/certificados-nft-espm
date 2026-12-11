// A arte do aluno nunca sobe como veio: é desenhada num canvas 1600×1131 e exportada como JPEG novo.
// O que sobe é o que o canvas desenhou, então EXIF, GPS e miniatura do original ficam para trás.
import { lerArte } from '../../certificado';

export const LARGURA = 1600;
export const ALTURA = 1131;
const QUALIDADES = [0.85, 0.7, 0.55]; // se passar de 1 MB, tenta de novo mais comprimida
const TIPOS = ['image/png', 'image/jpeg'];
const PREFIXO = 'data:image/jpeg;base64,';

export type ResultadoRedesenho = { ok: true; base64: string } | { ok: false; erro: 'formato' | 'pesada' };

interface Fonte { imagem: CanvasImageSource; largura: number; altura: number; fechar: () => void }

async function carregar(arquivo: Blob): Promise<Fonte> {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(arquivo);
      return { imagem: b, largura: b.width, altura: b.height, fechar: () => b.close() };
    } catch {
      // cai para o <img>: alguns navegadores abrem por aqui o que o bitmap recusa
    }
  }
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    await new Promise<void>((ok, falha) => {
      img.onload = () => ok();
      img.onerror = () => falha(new Error('não abriu'));
      img.src = url;
    });
    return { imagem: img, largura: img.naturalWidth, altura: img.naturalHeight, fechar: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Devolve só o base64, SEM "data:image/jpeg;base64," (o servidor recusa o prefixo).
export async function redesenhar(arquivo: File): Promise<ResultadoRedesenho> {
  if (!TIPOS.includes(arquivo.type)) return { ok: false, erro: 'formato' };
  let fonte: Fonte;
  try {
    fonte = await carregar(arquivo);
  } catch {
    return { ok: false, erro: 'formato' };
  }
  try {
    if (!(fonte.largura > 0 && fonte.altura > 0)) return { ok: false, erro: 'formato' };
    const canvas = document.createElement('canvas');
    canvas.width = LARGURA;
    canvas.height = ALTURA;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, erro: 'formato' };
    ctx.fillStyle = '#ffffff'; // PNG transparente vira JPEG sobre branco, não sobre preto
    ctx.fillRect(0, 0, LARGURA, ALTURA);
    const escala = Math.max(LARGURA / fonte.largura, ALTURA / fonte.altura); // cobre a moldura; o excesso é cortado
    const w = fonte.largura * escala;
    const h = fonte.altura * escala;
    ctx.drawImage(fonte.imagem, (LARGURA - w) / 2, (ALTURA - h) / 2, w, h);
    for (const q of QUALIDADES) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (!url.startsWith(PREFIXO)) return { ok: false, erro: 'formato' }; // navegador não exportou JPEG
      const base64 = url.slice(PREFIXO.length);
      const lida = lerArte(base64);
      if (lida.ok) return { ok: true, base64 };
      if (lida.erro !== 'arte-grande') return { ok: false, erro: 'formato' };
    }
    return { ok: false, erro: 'pesada' };
  } finally {
    fonte.fechar();
  }
}
