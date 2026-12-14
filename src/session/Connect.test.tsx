import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { save, readSession, clearSession } from './storage';
import { Connect } from './Connect';

const { cadeia: chain } = vi.hoisted(() => ({ cadeia: { conectar: vi.fn(), estimar: vi.fn(), recuperarContratos: vi.fn(), checarContrato: vi.fn() } }));
vi.mock('../chain', () => ({ chain }));

const ACCOUNT = '0xAAAA000000000000000000000000000000000001';
const CONNECTION = { conta: ACCOUNT, chainId: 11155111, saldoWei: 5n };
beforeEach(() => {
  localStorage.clear(); clearSession();
  chain.conectar.mockResolvedValue(CONNECTION);
  chain.estimar.mockResolvedValue({ custoWei: 1n, faltaWei: 0n });
  chain.recuperarContratos.mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function click() {
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  return screen.findByRole('alert');
}

it.each([
  ['recusa (mensagem em inglês)', Object.assign(new Error('User rejected the request.'), { code: 4001 }), 'Você recusou o pedido na MetaMask.'],
  ['rede/fetch (mensagem em inglês)', new TypeError('Failed to fetch'), 'Não consegui falar com a rede. Tente de novo.'],
  ['outro erro', new Error('Internal JSON-RPC error.'), 'Algo deu errado. Tente de novo.'],
])('%s: aparece em português, sem a mensagem crua', async (_n, error, expected) => {
  chain.conectar.mockRejectedValue(error);
  const alert = await click();
  expect(alert.textContent).toBe(expected);
  expect(alert.textContent).not.toMatch(/rejected|fetch|JSON-RPC/i);
  expect(readSession().conexao).toBeUndefined();
});

it('erro ao calcular o custo não parece falha de conexão', async () => {
  chain.estimar.mockRejectedValue(new Error('execution reverted'));
  const alert = await click();
  expect(alert.textContent).toBe('Conectei, mas não consegui calcular o custo. Tente de novo.');
});

it('conectar grava a conexão na Sessao e mostra conta, rede e saldo', async () => {
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(readSession().conexao).toEqual(CONNECTION);
  expect(screen.getByText('0xAAAA…0001')).toBeTruthy();
  expect(screen.getAllByText('Sepolia')).toHaveLength(2); // o termo da frase (com o "?") e a rede do resumo
  expect(screen.getByText(/0\.0000 SepoliaETH/)).toBeTruthy();
});

it('rede diferente da Sepolia: mensagem de outra rede e nada é gravado', async () => {
  chain.conectar.mockResolvedValue({ ...CONNECTION, chainId: 1 });
  const alert = await click();
  expect(alert.textContent).toBe('Sua carteira está em outra rede. Troque para a Sepolia e clique de novo.');
  expect(readSession().conexao).toBeUndefined();
});

it('falta saldo: mostra quanto falta e o faucet', async () => {
  chain.estimar.mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n });
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  expect((await screen.findByText(/Faltam 0\.0020 SepoliaETH/)).textContent).toContain('faucet');
  expect(screen.getByRole('link', { name: /faucet/ }).getAttribute('href')).toMatch(/^https:/);
});

const SAVED = '0x7a3F000000000000000000000000000000009c21';
const NOTICE = 'O contrato guardado neste navegador não é desta carteira e foi descartado.';

async function connectWithContract() {
  save({ contrato: SAVED, resultados: [{ membro: ACCOUNT, status: 'emitido', tokenId: 1n }] });
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await waitFor(() => expect(chain.recuperarContratos).toHaveBeenCalled());
}

it('contrato guardado que não é desta carteira: é descartado (com os resultados) e o aviso aparece', async () => {
  chain.checarContrato.mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  await connectWithContract();
  expect(chain.checarContrato).toHaveBeenCalledWith(SAVED);
  expect(readSession().contrato).toBeUndefined();
  expect(readSession().resultados).toEqual([]);
  expect(readSession().conexao).toEqual(CONNECTION);
  expect(await screen.findByText(NOTICE)).toBeTruthy();
});

it('contrato guardado que é desta carteira: fica, sem aviso', async () => {
  chain.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  await connectWithContract();
  expect(readSession().contrato).toBe(SAVED);
  expect(readSession().resultados).toHaveLength(1);
  expect(screen.queryByText(NOTICE)).toBeNull();
});

it('checagem que falha por rede não é veredito: o contrato fica', async () => {
  chain.checarContrato.mockRejectedValue(new TypeError('Failed to fetch'));
  await connectWithContract();
  expect(readSession().contrato).toBe(SAVED);
  expect(screen.queryByText(NOTICE)).toBeNull();
});

it('recuperação: "Continuar com o contrato" grava o contrato na Sessao e chama onContrato', async () => {
  chain.recuperarContratos.mockResolvedValue([SAVED]);
  const onContract = vi.fn();
  render(<Connect onContrato={onContract} />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByText(`Continuar com o contrato ${SAVED}`));
  expect(readSession().contrato).toBe(SAVED);
  expect(onContract).toHaveBeenCalledWith(SAVED);
});

it('não há mais botão de passo seguinte', async () => {
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(screen.queryByText(/preparar o certificado/)).toBeNull();
});

it('conectou na rede certa: aviso ok com a conta abreviada e a rede; some no clique seguinte', async () => {
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  const ok = await screen.findByText('Conectado: conta 0xAAAA…0001 na rede Sepolia.');
  expect(ok.className).toContain('ui-aviso-ok');
  chain.conectar.mockReturnValue(new Promise(() => undefined));
  fireEvent.click(screen.getByText('Conectar de novo'));
  expect(screen.queryByText(/^Conectado:/)).toBeNull();
});

it('falhou: sem aviso ok', async () => {
  chain.conectar.mockRejectedValue(new Error('Internal JSON-RPC error.'));
  await click();
  expect(screen.queryByText(/^Conectado:/)).toBeNull();
});

// ---- F7v1 P1-4: trocar de carteira pergunta pela arte guardada (nada é apagado sem o clique) ----
const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
const TITLE = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
const ARTWORK_A = { cidArte: 'bafyArteA', cidJson: 'bafyJsonA', origem: 'gerada', conferida: false } as const;
async function connectWithContractOfOther(session: Parameters<typeof save>[0]) {
  chain.checarContrato.mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  save({ contrato: CONTRACT, ...session });
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('O contrato guardado neste navegador não é desta carteira e foi descartado.');
}

it('P1-4: contrato de outra carteira descartado + arte na Sessão: pergunta com o título e 2 botões; nada é apagado ainda', async () => {
  await connectWithContractOfOther({ arte: ARTWORK_A, campos: [TITLE] });
  expect(screen.getByText('A arte guardada (Equipe A) pode ser de outra equipe. É da sua?')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'É nossa, manter' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Não é, descartar a arte' })).toBeTruthy();
  expect(readSession().arte).toEqual(ARTWORK_A);
  expect(readSession().campos).toHaveLength(1);
});

it('P1-4: "Não é, descartar a arte" apaga arte e campos da Sessão e a pergunta some', async () => {
  await connectWithContractOfOther({ arte: ARTWORK_A, campos: [TITLE] });
  fireEvent.click(screen.getByRole('button', { name: 'Não é, descartar a arte' }));
  expect(readSession().arte).toBeUndefined();
  expect(readSession().campos).toBeUndefined();
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
});

it('P1-4: "É nossa, manter" deixa arte e campos iguais e a pergunta some', async () => {
  await connectWithContractOfOther({ arte: ARTWORK_A, campos: [TITLE] });
  fireEvent.click(screen.getByRole('button', { name: 'É nossa, manter' }));
  expect(readSession().arte).toEqual(ARTWORK_A);
  expect(readSession().campos).toHaveLength(1);
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
});

it('P1-4: arte colada (sem campos) pergunta como "arte colada"; sem arte, só o aviso de hoje, sem pergunta', async () => {
  await connectWithContractOfOther({ arte: { ...ARTWORK_A, origem: 'colada' } });
  expect(screen.getByText('A arte guardada (arte colada) pode ser de outra equipe. É da sua?')).toBeTruthy();
  cleanup(); clearSession();
  await connectWithContractOfOther({});
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
  expect(screen.queryByRole('button', { name: /descartar a arte/ })).toBeNull();
});

it('P1-4: contrato da mesma carteira (ok) não pergunta nada e guarda a arte', async () => {
  chain.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  save({ contrato: CONTRACT, arte: ARTWORK_A, campos: [TITLE] });
  render(<Connect />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
  expect(readSession().arte).toEqual(ARTWORK_A);
});
