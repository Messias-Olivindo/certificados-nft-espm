// Arte do aluno: base64 → bytes, mime pela ASSINATURA dos bytes (nunca pelo pedido). Só atob/btoa: roda no navegador e no Node.
import { LIMITS } from './rules.ts';

export type ArtworkMime = 'image/png' | 'image/jpeg';

// "binário" = string com um caractere por byte (o que atob devolve e btoa aceita).
// Estrutura mínima, não só a assinatura (T07-38): PNG = assinatura + IHDR logo depois e chunk IEND fechando o arquivo;
// JPEG = SOI (FF D8 FF) no início e EOI (FF D9) no fim. Arquivo cortado ou de 8 bytes não passa.
const PNG_START = '\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR';
const PNG_IEND = '\0\0\0\0IEND'; // seguido dos 4 bytes do CRC: os 12 últimos bytes do arquivo
export function mimeOfSignature(binary: string): ArtworkMime | null {
  if (binary.startsWith(PNG_START) && binary.slice(-12, -4) === PNG_IEND) return 'image/png';
  if (binary.startsWith('\xff\xd8\xff') && binary.endsWith('\xff\xd9')) return 'image/jpeg';
  return null;
}

// Só base64 canônico (btoa(atob(s)) === s): URL-safe, espaço, aspas, "data:" na frente ou padding errado → null.
export function decodeStrict(base64: string): string | null {
  try {
    const binary = atob(base64);
    return btoa(binary) === base64 ? binary : null;
  } catch {
    return null;
  }
}

export type ArtworkResult =
  | { ok: true; mime: ArtworkMime; bytes: Uint8Array }
  | { ok: false; erro: 'arte-grande' | 'arte-invalida' };

// Estrito (para o servidor): a string tem que ser base64 canônico, PNG/JPEG e ≤ 1 MB.
export function readArtwork(base64: string): ArtworkResult {
  if (base64.length > LIMITS.arteCaracteres) return { ok: false, erro: 'arte-grande' };
  const binary = decodeStrict(base64);
  if (binary === null) return { ok: false, erro: 'arte-invalida' };
  const mime = mimeOfSignature(binary);
  if (!mime) return { ok: false, erro: 'arte-invalida' };
  if (binary.length > LIMITS.arteBytes) return { ok: false, erro: 'arte-grande' };
  return { ok: true, mime, bytes: Uint8Array.from(binary, (c) => c.charCodeAt(0)) };
}
