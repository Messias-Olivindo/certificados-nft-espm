import { cleanup, render, screen, waitFor, act } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { criarCadeia, type CadeiaReal } from '../cadeia/cadeia';
import { REDE } from '../cadeia/rede';
import type { Conexao, Endereco } from '../contracts/tipos';
import { gravar, lerSessao, limparSessao } from './armazenamento';
import { limparCarteiraMudou, usarCarteiraMudou, usarCarteiraViva } from './carteira';
import { instalarCarteira, removerCarteira } from './carteiraFalsa';

// cadeia REAL (criarCadeia), uma nova por teste: a de produção guarda a conta entre testes
const h = vi.hoisted(() => ({ cadeia: undefined as unknown as CadeiaReal }));
vi.mock('../cadeia', () => ({ get cadeia() { return h.cadeia; } }));

const A = '0xAAAA000000000000000000000000000000000001' as Endereco;
const B = '0xBBBB000000000000000000000000000000000002' as Endereco;
const CONTRATO = '0x7a3F000000000000000000000000000000009c21' as Endereco;
const CONEXAO: Conexao = { conta: A, chainId: 11155111, saldoWei: 5n };
const ARTE = { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } as const;

function Vivo() {
  usarCarteiraViva();
  return <p>{usarCarteiraMudou() ? 'mudou' : 'ok'}</p>;
}
const esperar = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => { localStorage.clear(); limparSessao(); limparCarteiraMudou(); h.cadeia = criarCadeia(REDE); });
afterEach(() => { cleanup(); removerCarteira(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function sessaoGravada() { gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE }); }

it('reconfirmação: conta (sem diferenciar caixa) e rede batem = mantém, e nunca pede pop-up', async () => {
  const c = instalarCarteira({ eth_accounts: [A.toLowerCase()], eth_chainId: '0xaa36a7' });
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(c.request).toHaveBeenCalledTimes(2));
  await esperar();
  expect(lerSessao().conexao).toEqual(CONEXAO);
  expect(c.request.mock.calls.map(([a]) => a.method).sort()).toEqual(['eth_accounts', 'eth_chainId']);
});

it('conta diferente: descarta só a conexão', async () => {
  instalarCarteira({ eth_accounts: [B], eth_chainId: '0xaa36a7' });
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
  expect(lerSessao().contrato).toBe(CONTRATO);
  expect(lerSessao().arte).toEqual(ARTE);
});

it('chainId diferente: descarta só a conexão', async () => {
  instalarCarteira({ eth_accounts: [A], eth_chainId: '0x1' });
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
  expect(lerSessao().contrato).toBe(CONTRATO);
});

it('lista de contas vazia: descarta a conexão', async () => {
  instalarCarteira({ eth_accounts: [], eth_chainId: '0xaa36a7' });
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
});

it('sem window.ethereum: descarta a conexão', async () => {
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
  expect(lerSessao().contrato).toBe(CONTRATO);
});

it('chamada que falha: descarta a conexão', async () => {
  instalarCarteira({ eth_accounts: new Error('boom'), eth_chainId: '0xaa36a7' });
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
});

it('corrida: se o aluno conectou outra conta enquanto a conferência rodava, a nova conexão fica', async () => {
  const c = instalarCarteira({ eth_accounts: [B], eth_chainId: '0xaa36a7' });
  sessaoGravada();
  let solta!: () => void;
  const porta = new Promise<void>((r) => { solta = r; });
  c.request.mockImplementation(async ({ method }) => { await porta; return method === 'eth_accounts' ? [B] : '0xaa36a7'; });
  render(<Vivo />);
  gravar({ conexao: { conta: B, chainId: 11155111, saldoWei: 9n } }); // conectou enquanto isso
  solta();
  await esperar();
  expect(lerSessao().conexao?.conta).toBe(B);
});

it('sem conexão gravada: não chama a carteira', async () => {
  const c = instalarCarteira();
  render(<Vivo />);
  await esperar();
  expect(c.request).not.toHaveBeenCalled();
});

it('troca de conta ao vivo: limpa conexão, contrato e resultados; arte fica; avisa; não reconecta', async () => {
  const c = instalarCarteira({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });
  render(<Vivo />);
  await esperar();
  expect(screen.getByText('ok')).toBeTruthy();
  await c.emitir('accountsChanged', [B]);
  const s = lerSessao();
  expect(s.conexao).toBeUndefined();
  expect(s.contrato).toBeUndefined();
  expect(s.resultados).toEqual([]);
  expect(s.arte).toEqual(ARTE);
  expect(screen.getByText('mudou')).toBeTruthy();
  expect(c.request.mock.calls.map(([a]) => a.method)).not.toContain('eth_requestAccounts');
});

it('troca de rede e lista de contas vazia também limpam', async () => {
  const c = instalarCarteira({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  render(<Vivo />);
  await c.emitir('chainChanged', '0x1');
  expect(lerSessao().conexao).toBeUndefined();
  expect(lerSessao().contrato).toBeUndefined();
  limparCarteiraMudou();
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  await c.emitir('accountsChanged', []);
  expect(lerSessao().contrato).toBeUndefined();
});

it('a MetaMask avisando da conta que já é a da sessão (acabou de conectar) não é mudança', async () => {
  const c = instalarCarteira({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  render(<Vivo />);
  await c.emitir('accountsChanged', [A.toLowerCase()]);
  await c.emitir('chainChanged', '0xaa36a7');
  expect(lerSessao().conexao).toEqual(CONEXAO);
  expect(screen.getByText('ok')).toBeTruthy();
});

it('visitante sem nada na sessão: mudar a carteira não grava nada nem avisa', async () => {
  const c = instalarCarteira();
  render(<Vivo />);
  await c.emitir('accountsChanged', [B]);
  expect(localStorage.getItem('espm.sessao.v1')).toBeNull();
  expect(screen.getByText('ok')).toBeTruthy();
});

it('remove os ouvintes ao desmontar', () => {
  const c = instalarCarteira();
  const { unmount } = render(<Vivo />);
  expect(c.ouvintes.accountsChanged).toHaveLength(1);
  unmount();
  expect(c.ouvintes.accountsChanged).toEqual([]);
  expect(c.ouvintes.chainChanged).toEqual([]);
});

it('D1: a MetaMask bloqueada derruba a conexão; ao reconectar a MESMA conta, contrato e resultados ficam', async () => {
  const c = instalarCarteira({ eth_accounts: [], eth_chainId: '0xaa36a7' });
  gravar({ conexao: CONEXAO, contrato: CONTRATO, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
  await c.emitir('accountsChanged', [A]);
  await c.emitir('chainChanged', '0xaa36a7');
  expect(lerSessao().contrato).toBe(CONTRATO);
  expect(lerSessao().resultados).toHaveLength(1);
  expect(screen.getByText('ok')).toBeTruthy(); // nenhum aviso "a carteira mudou"
});

it('controle: com conexão gravada, outra conta ainda limpa tudo', async () => {
  const c = instalarCarteira({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  gravar({ conexao: CONEXAO, contrato: CONTRATO, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });
  render(<Vivo />);
  await esperar();
  await c.emitir('accountsChanged', [B]);
  expect(lerSessao().contrato).toBeUndefined();
  expect(lerSessao().resultados).toEqual([]);
  expect(screen.getByText('mudou')).toBeTruthy();
});

// ---------- B-P1: depois de recarregar, a cadeia volta a ter a conta (sem pop-up) ----------
function simularRpc() {
  vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init: { body: string }) => {
    const { id, method } = JSON.parse(init.body) as { id: number; method: string };
    const result = method === 'eth_gasPrice' ? '0x3b9aca00' : method === 'eth_getBalance' ? '0xde0b6b3a7640000' : null;
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { headers: { 'content-type': 'application/json' } });
  }));
}

it('recarregar: reconfirmação ok → a cadeia real passa a ter a conta (estimar funciona), sem eth_requestAccounts', async () => {
  simularRpc();
  const c = instalarCarteira({ eth_accounts: [A.toLowerCase()], eth_chainId: '0xaa36a7' });
  const retomar = vi.spyOn(h.cadeia, 'retomar');
  await expect(h.cadeia.estimar({ emitir: 1 })).rejects.toThrow('Conecte a MetaMask primeiro.'); // controle: página recém-aberta
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(retomar).toHaveBeenCalledWith(A));
  await expect(h.cadeia.estimar({ emitir: 1 })).resolves.toMatchObject({ faltaWei: 0n });
  expect(c.request.mock.calls.map(([a]) => a.method)).not.toContain('eth_requestAccounts');
});

it('reconfirmação que NÃO bate: a cadeia não retoma e a conexão cai', async () => {
  instalarCarteira({ eth_accounts: [B], eth_chainId: '0xaa36a7' });
  const retomar = vi.spyOn(h.cadeia, 'retomar');
  sessaoGravada();
  render(<Vivo />);
  await waitFor(() => expect(lerSessao().conexao).toBeUndefined());
  expect(retomar).not.toHaveBeenCalled();
  await expect(h.cadeia.estimar({ emitir: 1 })).rejects.toThrow('Conecte a MetaMask primeiro.');
});

it('corrida: a conexão da sessão mudou durante a conferência: não retoma a conta antiga', async () => {
  const c = instalarCarteira({ eth_accounts: [A], eth_chainId: '0xaa36a7' });
  const retomar = vi.spyOn(h.cadeia, 'retomar');
  sessaoGravada();
  let solta!: () => void;
  const porta = new Promise<void>((r) => { solta = r; });
  c.request.mockImplementation(async ({ method }) => { await porta; return method === 'eth_accounts' ? [A] : '0xaa36a7'; });
  render(<Vivo />);
  gravar({ conexao: { conta: B, chainId: 11155111, saldoWei: 9n } });
  solta();
  await esperar();
  expect(retomar).not.toHaveBeenCalled();
});
