import { formatEther } from 'viem';

export const abbreviate = (e: string) => (e.length > 12 ? `${e.slice(0, 6)}…${e.slice(-4)}` : e);

// 4 casas, cortando (sem arredondar para cima) e sem perder precisão: parte do bigint exato.
export function formatEth(wei: bigint): string {
  const [i, f = ''] = formatEther(wei).split('.');
  return `${i}.${f.padEnd(4, '0').slice(0, 4)}`;
}
