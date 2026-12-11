import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gravar, lerSessao, limparSessao } from './armazenamento';
import { Conectar } from './Conectar';

const { cadeia } = vi.hoisted(() => ({ cadeia: { conectar: vi.fn(), estimar: vi.fn(), recuperarContratos: vi.fn(), checarContrato: vi.fn() } }));
vi.mock('../cadeia', () => ({ cadeia }));

const CONTA = '0xAAAA000000000000000000000000000000000001';
const CONEXAO = { conta: CONTA, chainId: 11155111, saldoWei: 5n };
beforeEach(() => {
  localStorage.clear(); limparSessao();
  cadeia.conectar.mockResolvedValue(CONEXAO);
  cadeia.estimar.mockResolvedValue({ custoWei: 1n, faltaWei: 0n });
  cadeia.recuperarContratos.mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function clicar() {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  return screen.findByRole('alert');
}

it.each([
  ['recusa (mensagem em inglês)', Object.assign(new Error('User rejected the request.'), { code: 4001 }), 'Você recusou o pedido na MetaMask.'],
  ['rede/fetch (mensagem em inglês)', new TypeError('Failed to fetch'), 'Não consegui falar com a rede. Tente de novo.'],
  ['outro erro', new Error('Internal JSON-RPC error.'), 'Algo deu errado. Tente de novo.'],
])('%s: aparece em português, sem a mensagem crua', async (_n, erro, esperado) => {
  cadeia.conectar.mockRejectedValue(erro);
  const alerta = await clicar();
  expect(alerta.textContent).toBe(esperado);
  expect(alerta.textContent).not.toMatch(/rejected|fetch|JSON-RPC/i);
  expect(lerSessao().conexao).toBeUndefined();
});

it('erro ao calcular o custo não parece falha de conexão', async () => {
  cadeia.estimar.mockRejectedValue(new Error('execution reverted'));
  const alerta = await clicar();
  expect(alerta.textContent).toBe('Conectei, mas não consegui calcular o custo. Tente de novo.');
});

it('conectar grava a conexão na Sessao e mostra conta, rede e saldo', async () => {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(lerSessao().conexao).toEqual(CONEXAO);
  expect(screen.getByText('0xAAAA…0001')).toBeTruthy();
  expect(screen.getByText('Sepolia')).toBeTruthy();
  expect(screen.getByText(/0\.0000 SepoliaETH/)).toBeTruthy();
});

it('rede diferente da Sepolia: mensagem de outra rede e nada é gravado', async () => {
  cadeia.conectar.mockResolvedValue({ ...CONEXAO, chainId: 1 });
  const alerta = await clicar();
  expect(alerta.textContent).toBe('Sua carteira está em outra rede. Troque para a Sepolia e clique de novo.');
  expect(lerSessao().conexao).toBeUndefined();
});

it('falta saldo: mostra quanto falta e o faucet', async () => {
  cadeia.estimar.mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n });
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  expect((await screen.findByText(/Faltam 0\.0020 SepoliaETH/)).textContent).toContain('faucet');
  expect(screen.getByRole('link', { name: /faucet/ }).getAttribute('href')).toMatch(/^https:/);
});

const GUARDADO = '0x7a3F000000000000000000000000000000009c21';
const AVISO = 'O contrato guardado neste navegador não é desta carteira e foi descartado.';

async function conectarComContrato() {
  gravar({ contrato: GUARDADO, resultados: [{ membro: CONTA, status: 'emitido', tokenId: 1n }] });
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await waitFor(() => expect(cadeia.recuperarContratos).toHaveBeenCalled());
}

it('contrato guardado que não é desta carteira: é descartado (com os resultados) e o aviso aparece', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  await conectarComContrato();
  expect(cadeia.checarContrato).toHaveBeenCalledWith(GUARDADO);
  expect(lerSessao().contrato).toBeUndefined();
  expect(lerSessao().resultados).toEqual([]);
  expect(lerSessao().conexao).toEqual(CONEXAO);
  expect(await screen.findByText(AVISO)).toBeTruthy();
});

it('contrato guardado que é desta carteira: fica, sem aviso', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  await conectarComContrato();
  expect(lerSessao().contrato).toBe(GUARDADO);
  expect(lerSessao().resultados).toHaveLength(1);
  expect(screen.queryByText(AVISO)).toBeNull();
});

it('checagem que falha por rede não é veredito: o contrato fica', async () => {
  cadeia.checarContrato.mockRejectedValue(new TypeError('Failed to fetch'));
  await conectarComContrato();
  expect(lerSessao().contrato).toBe(GUARDADO);
  expect(screen.queryByText(AVISO)).toBeNull();
});

it('recuperação: "Continuar com o contrato" grava o contrato na Sessao e chama onContrato', async () => {
  cadeia.recuperarContratos.mockResolvedValue([GUARDADO]);
  const onContrato = vi.fn();
  render(<Conectar onContrato={onContrato} />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByText(`Continuar com o contrato ${GUARDADO}`));
  expect(lerSessao().contrato).toBe(GUARDADO);
  expect(onContrato).toHaveBeenCalledWith(GUARDADO);
});

it('não há mais botão de passo seguinte', async () => {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(screen.queryByText(/preparar o certificado/)).toBeNull();
});

it('conectou na rede certa: aviso ok com a conta abreviada e a rede; some no clique seguinte', async () => {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  const ok = await screen.findByText('Conectado: conta 0xAAAA…0001 na rede Sepolia.');
  expect(ok.className).toContain('ui-aviso-ok');
  cadeia.conectar.mockReturnValue(new Promise(() => undefined));
  fireEvent.click(screen.getByText('Conectar de novo'));
  expect(screen.queryByText(/^Conectado:/)).toBeNull();
});

it('falhou: sem aviso ok', async () => {
  cadeia.conectar.mockRejectedValue(new Error('Internal JSON-RPC error.'));
  await clicar();
  expect(screen.queryByText(/^Conectado:/)).toBeNull();
});
