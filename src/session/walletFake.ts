// Apoio dos testes: window.ethereum falso, com os ouvintes que a MetaMask teria.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

type F = (...a: unknown[]) => void;

export function installWallet(responses: { eth_accounts?: unknown; eth_chainId?: unknown } = {}) {
  const listeners: Record<string, F[]> = {};
  const request = vi.fn(async ({ method }: { method: string }) => {
    const r = responses[method as keyof typeof responses];
    if (r instanceof Error) throw r;
    return r;
  });
  (window as unknown as { ethereum: unknown }).ethereum = {
    request,
    on: (e: string, f: F) => { (listeners[e] ??= []).push(f); },
    removeListener: (e: string, f: F) => { listeners[e] = (listeners[e] ?? []).filter((x) => x !== f); },
  };
  return {
    request,
    ouvintes: listeners,
    emitir: (e: string, ...a: unknown[]) => act(async () => { (listeners[e] ?? []).forEach((f) => f(...a)); }),
  };
}

export const removeWallet = () => { delete (window as unknown as { ethereum?: unknown }).ethereum; };
