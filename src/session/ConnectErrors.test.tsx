// Mensagens de conexão com a cadeia REAL (src/chain) e uma MetaMask falsa: o texto de cadeia.ts chega à tela.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearSession } from './storage';
import { Connect } from './Connect';

const ACCOUNT = '0xAAAA000000000000000000000000000000000001';
const error = (code: number, message = 'x') => Object.assign(new Error(message), { code });

function metamask(response: Record<string, unknown>) {
  const request = vi.fn(async ({ method }: { method: string }) => {
    const r = response[method];
    if (r instanceof Error) throw r;
    return r;
  });
  (window as unknown as { ethereum: unknown }).ethereum = { request, on: () => undefined, removeListener: () => undefined };
}
async function click() {
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  return (await screen.findByRole('alert', {}, { timeout: 4000 })).textContent;
}
beforeEach(() => { localStorage.clear(); clearSession(); });
afterEach(() => { cleanup(); delete (window as unknown as { ethereum?: unknown }).ethereum; });

it('recusou (4001): "Você recusou a conexão…"', async () => {
  metamask({ eth_requestAccounts: error(4001, 'User rejected the request.') });
  expect(await click()).toBe('Você recusou a conexão na MetaMask. Clique em conectar de novo e aceite.');
});

it('pedido pendente (-32002): "já tem um pedido aberto"', async () => {
  metamask({ eth_requestAccounts: error(-32002, 'Request of type wallet_requestPermissions already pending') });
  expect(await click()).toContain('já tem um pedido aberto');
});

it('rede errada e troca recusada: "Este site só funciona na Sepolia"', async () => {
  metamask({ eth_requestAccounts: [ACCOUNT], eth_chainId: '0x1', wallet_switchEthereumChain: error(4001, 'User rejected the request.') });
  expect(await click()).toContain('Este site só funciona na Sepolia');
});

it('sem MetaMask: mensagem em português de cadeia.ts', async () => {
  expect(await click()).toContain('Não achei a MetaMask');
});

it('MetaMask sem nenhuma conta: "não liberou nenhuma conta"', async () => {
  metamask({ eth_requestAccounts: [] });
  expect(await click()).toContain('não liberou nenhuma conta');
});

it('erro em inglês sem acento: cai no genérico, nunca o texto cru', async () => {
  metamask({ eth_requestAccounts: error(-32603, 'Internal JSON-RPC error.') });
  const t = await click();
  expect(t).toBe('Algo deu errado. Tente de novo.');
  expect(t).not.toMatch(/JSON-RPC/);
});

it('RPC público responde em português (403): nunca mostra o texto cru do viem', async () => {
  metamask({ eth_requestAccounts: [ACCOUNT], eth_chainId: '0xaa36a7' });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Acesso bloqueado: você não tem permissão.</html>', { status: 403 })));
  try {
    const t = await click();
    expect(t).toBe('Algo deu errado. Tente de novo.');
    expect(t).not.toMatch(/Request body|eth_getBalance|HTTP request failed/);
  } finally { vi.unstubAllGlobals(); }
});
