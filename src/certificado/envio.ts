// Regras do envio que não dependem da Vercel: prazo e leitura do erro do Pinata.
import { FORMATO_ATE, FUSO_ATE_HORAS, PINATA_LIMITE_CORPO } from './regras.ts';

// Aberto até AAAA-MM-DD 23:59:59 -03:00 inclusive. Sem ATE ou com ATE fora do formato: encerrado (lado seguro).
export function prazoEncerrado(ate: string | undefined, agora: number): boolean {
  const m = ate === undefined ? null : FORMATO_ATE.exec(ate);
  if (!m) return true;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return true; // 2026-02-30
  const fim = Date.UTC(ano, mes - 1, dia + 1, FUSO_ATE_HORAS); // 00:00 -03:00 do dia seguinte
  return agora >= fim;
}

// O corpo só é lido para classificar: nunca repassado nem logado.
export function classificarErroPinata(status: number, corpo: string): 'limite-atingido' | 'pinata-falhou' {
  if (status === 429) return 'limite-atingido';
  if ((status === 401 || status === 403) && PINATA_LIMITE_CORPO.test(corpo)) return 'limite-atingido';
  return 'pinata-falhou';
}
