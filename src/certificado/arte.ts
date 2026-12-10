// Arte do aluno: base64 → bytes, mime pela ASSINATURA dos bytes (nunca pelo pedido). Só atob/btoa: roda no navegador e no Node.
import { LIMITES } from './regras.ts';

export type MimeArte = 'image/png' | 'image/jpeg';

// "binário" = string com um caractere por byte (o que atob devolve e btoa aceita).
export function mimeDaAssinatura(binario: string): MimeArte | null {
  const b = (i: number) => binario.charCodeAt(i);
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b(i) === v)) return 'image/png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  return null;
}

// Tolerante (para montarSvg): descarta o que não é base64 e ajusta o padding. Nunca lança.
export function decodificarTolerante(base64: string): string | null {
  let limpo = base64.replace(/[^A-Za-z0-9+/]/g, '');
  if (limpo.length % 4 === 1) limpo = limpo.slice(0, -1);
  try {
    return atob(limpo.padEnd(Math.ceil(limpo.length / 4) * 4, '='));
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
  let binario: string;
  try {
    binario = atob(base64);
    if (btoa(binario) !== base64) return { ok: false, erro: 'arte-invalida' };
  } catch {
    return { ok: false, erro: 'arte-invalida' };
  }
  const mime = mimeDaAssinatura(binario);
  if (!mime) return { ok: false, erro: 'arte-invalida' };
  if (binario.length > LIMITES.arteBytes) return { ok: false, erro: 'arte-grande' };
  return { ok: true, mime, bytes: Uint8Array.from(binario, (c) => c.charCodeAt(0)) };
}
