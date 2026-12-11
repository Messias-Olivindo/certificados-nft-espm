// Mensagens de conexão com a cadeia REAL (src/cadeia) e uma MetaMask falsa: o texto de cadeia.ts chega à tela.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { limparSessao } from './armazenamento';
import { Conectar } from './Conectar';

const CONTA = '0xAAAA000000000000000000000000000000000001';
const erro = (code: number, message = 'x') => Object.assign(new Error(message), { code });

function metamask(resposta: Record<string, unknown>) {
  const request = vi.fn(async ({ method }: { method: string }) => {
    const r = resposta[method];
    if (r instanceof Error) throw r;
    return r;
  });
  (window as unknown as { ethereum: unknown }).ethereum = { request, on: () => undefined, removeListener: () => undefined };
}
async function clicar() {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  return (await screen.findByRole('alert', {}, { timeout: 4000 })).textContent;
}
beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(() => { cleanup(); delete (window as unknown as { ethereum?: unknown }).ethereum; });

it('recusou (4001): "Você recusou a conexão…"', async () => {
  metamask({ eth_requestAccounts: erro(4001, 'User rejected the request.') });
  expect(await clicar()).toBe('Você recusou a conexão na MetaMask. Clique em conectar de novo e aceite.');
});

it('pedido pendente (-32002): "já tem um pedido aberto"', async () => {
  metamask({ eth_requestAccounts: erro(-32002, 'Request of type wallet_requestPermissions already pending') });
  expect(await clicar()).toContain('já tem um pedido aberto');
});

it('rede errada e troca recusada: "Este site só funciona na Sepolia"', async () => {
  metamask({ eth_requestAccounts: [CONTA], eth_chainId: '0x1', wallet_switchEthereumChain: erro(4001, 'User rejected the request.') });
  expect(await clicar()).toContain('Este site só funciona na Sepolia');
});

it('sem MetaMask: mensagem em português de cadeia.ts', async () => {
  expect(await clicar()).toContain('Não achei a MetaMask');
});

it('MetaMask sem nenhuma conta: "não liberou nenhuma conta"', async () => {
  metamask({ eth_requestAccounts: [] });
  expect(await clicar()).toContain('não liberou nenhuma conta');
});

it('erro em inglês sem acento: cai no genérico, nunca o texto cru', async () => {
  metamask({ eth_requestAccounts: erro(-32603, 'Internal JSON-RPC error.') });
  const t = await clicar();
  expect(t).toBe('Algo deu errado. Tente de novo.');
  expect(t).not.toMatch(/JSON-RPC/);
});

it('RPC público responde em português (403): nunca mostra o texto cru do viem', async () => {
  metamask({ eth_requestAccounts: [CONTA], eth_chainId: '0xaa36a7' });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Acesso bloqueado: você não tem permissão.</html>', { status: 403 })));
  try {
    const t = await clicar();
    expect(t).toBe('Algo deu errado. Tente de novo.');
    expect(t).not.toMatch(/Request body|eth_getBalance|HTTP request failed/);
  } finally { vi.unstubAllGlobals(); }
});
