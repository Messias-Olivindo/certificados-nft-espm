// Arte do aluno: base64 → bytes, mime pela ASSINATURA dos bytes (nunca pelo pedido). Só atob/btoa: roda no navegador e no Node.
import { LIMITES } from './regras.ts';

export type MimeArte = 'image/png' | 'image/jpeg';

// "binário" = string com um caractere por byte (o que atob devolve e btoa aceita).
// Estrutura mínima, não só a assinatura (T07-38): PNG = assinatura + IHDR logo depois e chunk IEND fechando o arquivo;
// JPEG = SOI (FF D8 FF) no início e EOI (FF D9) no fim. Arquivo cortado ou de 8 bytes não passa.
const PNG_INICIO = '\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR';
const PNG_IEND = '\0\0\0\0IEND'; // seguido dos 4 bytes do CRC: os 12 últimos bytes do arquivo
export function mimeDaAssinatura(binario: string): MimeArte | null {
  if (binario.startsWith(PNG_INICIO) && binario.slice(-12, -4) === PNG_IEND) return 'image/png';
  if (binario.startsWith('\xff\xd8\xff') && binario.endsWith('\xff\xd9')) return 'image/jpeg';
  return null;
}

// Só base64 canônico (btoa(atob(s)) === s): URL-safe, espaço, aspas, "data:" na frente ou padding errado → null.
export function decodificarEstrito(base64: string): string | null {
  try {
    const binario = atob(base64);
    return btoa(binario) === base64 ? binario : null;
  } catch {
    return null;
  }
}

export type ResultadoArte =
  | { ok: true; mime: MimeArte; bytes: Uint8Array }
  | { ok: false; erro: 'arte-grande' | 'arte-invalida' };

// Estrito (para o servidor): a string tem que ser base64 canônico, PNG/JPEG e ≤ 1 MB.
export function lerArte(base64: string): ResultadoArte {
  if (base64.length > LIMITES.arteCaracteres) return { ok: false, erro: 'arte-grande' };
  const binario = decodificarEstrito(base64);
  if (binario === null) return { ok: false, erro: 'arte-invalida' };
  const mime = mimeDaAssinatura(binario);
  if (!mime) return { ok: false, erro: 'arte-invalida' };
  if (binario.length > LIMITES.arteBytes) return { ok: false, erro: 'arte-grande' };
  return { ok: true, mime, bytes: Uint8Array.from(binario, (c) => c.charCodeAt(0)) };
}
