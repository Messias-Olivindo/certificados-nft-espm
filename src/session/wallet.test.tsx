import { cleanup, render, screen, waitFor, act } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createChain, type RealChain } from '../chain/chain';
import { NETWORK } from '../chain/network';
import type { Connection, Address } from '../contracts/types';
import { save, readSession, clearSession } from './storage';
import { clearWalletChanged, useWalletChanged, useWalletLive } from './wallet';
import { installWallet, removeWallet } from './walletFake';

// cadeia REAL (criarCadeia), uma nova por teste: a de produção guarda a conta entre testes
const h = vi.hoisted(() => ({ cadeia: undefined as unknown as RealChain }));
vi.mock('../chain', () => ({ get chain() { return h.cadeia; } }));

const A = '0xAAAA000000000000000000000000000000000001' as Address;
const B = '0xBBBB000000000000000000000000000000000002' as Address;
const CONTRACT = '0x7a3F000000000000000000000000000000009c21' as Address;
const CONNECTION: Connection = { conta: A, chainId: 11155111, saldoWei: 5n };
const ARTWORK = { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } as const;

function Live() {
  useWalletLive();
  return <p>{useWalletChanged() ? 'mudou' : 'ok'}</p>;
}
const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => { localStorage.clear(); clearSession(); clearWalletChanged(); h.cadeia = createChain(NETWORK); });
afterEach(() => { cleanup(); removeWallet(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function sessionSaved() { save({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK }); }

it('reconfirmação: conta (sem diferenciar caixa) e rede batem = mantém, e nunca pede pop-up', async () => {
  const c = installWallet({ eth_accounts: [A.toLowerCase()], eth_chainId: '0xaa36a7' });
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(c.request).toHaveBeenCalledTimes(2));
  await wait();
  expect(readSession().conexao).toEqual(CONNECTION);
  expect(c.request.mock.calls.map(([a]) => a.method).sort()).toEqual(['eth_accounts', 'eth_chainId']);
});

it('conta diferente: descarta só a conexão', async () => {
  installWallet({ eth_accounts: [B], eth_chainId: '0xaa36a7' });
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
  expect(readSession().contrato).toBe(CONTRACT);
  expect(readSession().arte).toEqual(ARTWORK);
});

it('chainId diferente: descarta só a conexão', async () => {
  installWallet({ eth_accounts: [A], eth_chainId: '0x1' });
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
  expect(readSession().contrato).toBe(CONTRACT);
});

it('lista de contas vazia: descarta a conexão', async () => {
  installWallet({ eth_accounts: [], eth_chainId: '0xaa36a7' });
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
});

it('sem window.ethereum: descarta a conexão', async () => {
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
  expect(readSession().contrato).toBe(CONTRACT);
});

it('chamada que falha: descarta a conexão', async () => {
  installWallet({ eth_accounts: new Error('boom'), eth_chainId: '0xaa36a7' });
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
});

it('corrida: se o aluno conectou outra conta enquanto a conferência rodava, a nova conexão fica', async () => {
  const c = installWallet({ eth_accounts: [B], eth_chainId: '0xaa36a7' });
  sessionSaved();
  let drops!: () => void;
  const porta = new Promise<void>((r) => { drops = r; });
  c.request.mockImplementation(async ({ method }) => { await porta; return method === 'eth_accounts' ? [B] : '0xaa36a7'; });
  render(<Live />);
  save({ conexao: { conta: B, chainId: 11155111, saldoWei: 9n } }); // conectou enquanto isso
  drops();
  await wait();
  expect(readSession().conexao?.conta).toBe(B);
});

it('sem conexão gravada: não chama a carteira', async () => {
  const c = installWallet();
  render(<Live />);
  await wait();
  expect(c.request).not.toHaveBeenCalled();
});

it('troca de conta ao vivo: limpa conexão, contrato e resultados; arte fica; avisa; não reconecta', async () => {
  const c = installWallet({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  save({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });
  render(<Live />);
  await wait();
  expect(screen.getByText('ok')).toBeTruthy();
  await c.emitir('accountsChanged', [B]);
  const s = readSession();
  expect(s.conexao).toBeUndefined();
  expect(s.contrato).toBeUndefined();
  expect(s.resultados).toEqual([]);
  expect(s.arte).toEqual(ARTWORK);
  expect(screen.getByText('mudou')).toBeTruthy();
  expect(c.request.mock.calls.map(([a]) => a.method)).not.toContain('eth_requestAccounts');
});

it('troca de rede e lista de contas vazia também limpam', async () => {
  const c = installWallet({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  save({ conexao: CONNECTION, contrato: CONTRACT });
  render(<Live />);
  await c.emitir('chainChanged', '0x1');
  expect(readSession().conexao).toBeUndefined();
  expect(readSession().contrato).toBeUndefined();
  clearWalletChanged();
  save({ conexao: CONNECTION, contrato: CONTRACT });
  await c.emitir('accountsChanged', []);
  expect(readSession().contrato).toBeUndefined();
});

it('a MetaMask avisando da conta que já é a da sessão (acabou de conectar) não é mudança', async () => {
  const c = installWallet({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  save({ conexao: CONNECTION, contrato: CONTRACT });
  render(<Live />);
  await c.emitir('accountsChanged', [A.toLowerCase()]);
  await c.emitir('chainChanged', '0xaa36a7');
  expect(readSession().conexao).toEqual(CONNECTION);
  expect(screen.getByText('ok')).toBeTruthy();
});

it('visitante sem nada na sessão: mudar a carteira não grava nada nem avisa', async () => {
  const c = installWallet();
  render(<Live />);
  await c.emitir('accountsChanged', [B]);
  expect(localStorage.getItem('espm.sessao.v1')).toBeNull();
  expect(screen.getByText('ok')).toBeTruthy();
});

it('remove os ouvintes ao desmontar', () => {
  const c = installWallet();
  const { unmount } = render(<Live />);
  expect(c.ouvintes.accountsChanged).toHaveLength(1);
  unmount();
  expect(c.ouvintes.accountsChanged).toEqual([]);
  expect(c.ouvintes.chainChanged).toEqual([]);
});

it('D1: a MetaMask bloqueada derruba a conexão; ao reconectar a MESMA conta, contrato e resultados ficam', async () => {
  const c = installWallet({ eth_accounts: [], eth_chainId: '0xaa36a7' });
  save({ conexao: CONNECTION, contrato: CONTRACT, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
  await c.emitir('accountsChanged', [A]);
  await c.emitir('chainChanged', '0xaa36a7');
  expect(readSession().contrato).toBe(CONTRACT);
  expect(readSession().resultados).toHaveLength(1);
  expect(screen.getByText('ok')).toBeTruthy(); // nenhum aviso "a carteira mudou"
});

it('controle: com conexão gravada, outra conta ainda limpa tudo', async () => {
  const c = installWallet({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  save({ conexao: CONNECTION, contrato: CONTRACT, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });
  render(<Live />);
  await wait();
  await c.emitir('accountsChanged', [B]);
  expect(readSession().contrato).toBeUndefined();
  expect(readSession().resultados).toEqual([]);
  expect(screen.getByText('mudou')).toBeTruthy();
});

// ---------- B-P1: depois de recarregar, a cadeia volta a ter a conta (sem pop-up) ----------
function simulateRpc() {
  vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init: { body: string }) => {
    const { id, method } = JSON.parse(init.body) as { id: number; method: string };
    const result = method === 'eth_gasPrice' ? '0x3b9aca00' : method === 'eth_getBalance' ? '0xde0b6b3a7640000' : null;
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { headers: { 'content-type': 'application/json' } });
  }));
}

it('recarregar: reconfirmação ok → a cadeia real passa a ter a conta (estimar funciona), sem eth_requestAccounts', async () => {
  simulateRpc();
  const c = installWallet({ eth_accounts: [A.toLowerCase()], eth_chainId: '0xaa36a7' });
  const resume = vi.spyOn(h.cadeia, 'retomar');
  await expect(h.cadeia.estimar({ emitir: 1 })).rejects.toThrow('Conecte a MetaMask primeiro.'); // controle: página recém-aberta
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(resume).toHaveBeenCalledWith(A));
  await expect(h.cadeia.estimar({ emitir: 1 })).resolves.toMatchObject({ faltaWei: 0n });
  expect(c.request.mock.calls.map(([a]) => a.method)).not.toContain('eth_requestAccounts');
});

it('reconfirmação que NÃO bate: a cadeia não retoma e a conexão cai', async () => {
  installWallet({ eth_accounts: [B], eth_chainId: '0xaa36a7' });
  const resume = vi.spyOn(h.cadeia, 'retomar');
  sessionSaved();
  render(<Live />);
  await waitFor(() => expect(readSession().conexao).toBeUndefined());
  expect(resume).not.toHaveBeenCalled();
  await expect(h.cadeia.estimar({ emitir: 1 })).rejects.toThrow('Conecte a MetaMask primeiro.');
});

it('corrida: a conexão da sessão mudou durante a conferência: não retoma a conta antiga', async () => {
  const c = installWallet({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  const resume = vi.spyOn(h.cadeia, 'retomar');
  sessionSaved();
  let drops!: () => void;
  const porta = new Promise<void>((r) => { drops = r; });
  c.request.mockImplementation(async ({ method }) => { await porta; return method === 'eth_accounts' ? [A] : '0xaa36a7'; });
  render(<Live />);
  save({ conexao: { conta: B, chainId: 11155111, saldoWei: 9n } });
  drops();
  await wait();
  expect(resume).not.toHaveBeenCalled();
});
