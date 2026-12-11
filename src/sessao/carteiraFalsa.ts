// Apoio dos testes: window.ethereum falso, com os ouvintes que a MetaMask teria.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

type F = (...a: unknown[]) => void;

export function instalarCarteira(respostas: { eth_accounts?: unknown; eth_chainId?: unknown } = {}) {
  const ouvintes: Record<string, F[]> = {};
  const request = vi.fn(async ({ method }: { method: string }) => {
    const r = respostas[method as keyof typeof respostas];
    if (r instanceof Error) throw r;
    return r;
  });
  (window as unknown as { ethereum: unknown }).ethereum = {
    request,
    on: (e: string, f: F) => { (ouvintes[e] ??= []).push(f); },
    removeListener: (e: string, f: F) => { ouvintes[e] = (ouvintes[e] ?? []).filter((x) => x !== f); },
  };
  return {
    request,
    ouvintes,
    emitir: (e: string, ...a: unknown[]) => act(async () => { (ouvintes[e] ?? []).forEach((f) => f(...a)); }),
  };
}

export const removerCarteira = () => { delete (window as unknown as { ethereum?: unknown }).ethereum; };
