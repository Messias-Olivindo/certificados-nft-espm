// Regras do envio que não dependem da Vercel: prazo e leitura do erro do Pinata.
import { FORMAT_UNTIL, TIMEZONE_UNTIL_HOURS, PINATA_ERROR_BY_STATUS } from './rules.ts';

// Aberto até AAAA-MM-DD 23:59:59 -03:00 inclusive. Sem ATE ou com ATE fora do formato: encerrado (lado seguro).
export function deadlineClosed(until: string | undefined, agora: number): boolean {
  const m = until === undefined ? null : FORMAT_UNTIL.exec(until);
  if (!m) return true;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(Date.UTC(year, month - 1, day));
  if (data.getUTCFullYear() !== year || data.getUTCMonth() !== month - 1 || data.getUTCDate() !== day) return true; // 2026-02-30
  const end = Date.UTC(year, month - 1, day + 1, TIMEZONE_UNTIL_HOURS); // 00:00 -03:00 do dia seguinte
  return agora >= end;
}

// Só o status decide (tabela em regras.ts); o corpo do Pinata nunca é lido.
export const classifyErrorPinata = (status: number): 'limite-atingido' | 'pinata-falhou' =>
  PINATA_ERROR_BY_STATUS.get(status) ?? 'pinata-falhou';
