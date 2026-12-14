// A arte do aluno nunca sobe como veio: é desenhada num canvas 1600×1131 e exportada como JPEG novo.
// O que sobe é o que o canvas desenhou, então EXIF, GPS e miniatura do original ficam para trás.
import { readArtwork } from '../../certificate';

export const WIDTH = 1600;
export const HEIGHT = 1131;
const QUALITIES = [0.85, 0.7, 0.55]; // se passar de 1 MB, tenta de novo mais comprimida
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const PREFIX = 'data:image/jpeg;base64,';

export type RedrawResult = { ok: true; base64: string } | { ok: false; erro: 'formato' | 'pesada' };

interface Source { imagem: CanvasImageSource; largura: number; altura: number; fechar: () => void }

async function load(file: Blob): Promise<Source> {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(file);
      return { imagem: b, largura: b.width, altura: b.height, fechar: () => b.close() };
    } catch {
      // cai para o <img>: alguns navegadores abrem por aqui o que o bitmap recusa
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((ok, failure) => {
      img.onload = () => ok();
      img.onerror = () => failure(new Error('não abriu'));
      img.src = url;
    });
    return { imagem: img, largura: img.naturalWidth, altura: img.naturalHeight, fechar: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Quem decide é a assinatura dos bytes: type e extensão vêm do nome do arquivo e mentem (um GIF chamado x.png).
function firstBytes(file: Blob): Promise<Uint8Array> {
  return new Promise((ok, failure) => {
    const reader = new FileReader();
    reader.onload = () => ok(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => failure(reader.error);
    reader.readAsArrayBuffer(file.slice(0, PNG.length));
  });
}

async function isPngOrJpeg(file: Blob): Promise<boolean> {
  try {
    const b = await firstBytes(file);
    return [PNG, JPEG].some((signature) => b.length >= signature.length && signature.every((v, i) => b[i] === v));
  } catch {
    return false;
  }
}

// Devolve só o base64, SEM "data:image/jpeg;base64," (o servidor recusa o prefixo).
export async function redraw(file: File): Promise<RedrawResult> {
  if (!(await isPngOrJpeg(file))) return { ok: false, erro: 'formato' };
  let source: Source;
  try {
    source = await load(file);
  } catch {
    return { ok: false, erro: 'formato' };
  }
  try {
    if (!(source.largura > 0 && source.altura > 0)) return { ok: false, erro: 'formato' };
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, erro: 'formato' };
    ctx.fillStyle = '#ffffff'; // PNG transparente vira JPEG sobre branco, não sobre preto
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const scale = Math.max(WIDTH / source.largura, HEIGHT / source.altura); // cobre a moldura; o excesso é cortado
    const w = source.largura * scale;
    const h = source.altura * scale;
    ctx.drawImage(source.imagem, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
    for (const q of QUALITIES) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (!url.startsWith(PREFIX)) return { ok: false, erro: 'formato' }; // navegador não exportou JPEG
      const base64 = url.slice(PREFIX.length);
      const lida = readArtwork(base64);
      if (lida.ok) return { ok: true, base64 };
      if (lida.erro !== 'arte-grande') return { ok: false, erro: 'formato' };
    }
    return { ok: false, erro: 'pesada' };
  } finally {
    source.fechar();
  }
}
