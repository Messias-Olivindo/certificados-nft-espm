import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { save, readSession, clearSession } from '../../session/storage';
import { AlreadyHaveContract } from './AlreadyHaveContract';

const { cadeia: chain } = vi.hoisted(() => ({ cadeia: { checarContrato: vi.fn() } }));
vi.mock('../../chain', () => ({ chain }));

const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
const OTHER = '0x51bE0000000000000000000000000000000004aa';
const A = '0xAAAA000000000000000000000000000000000001';
beforeEach(() => { localStorage.clear(); clearSession(); chain.checarContrato.mockReset(); });
afterEach(cleanup);

const type = (v: string) => fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: v } });
const connect = () => save({ conexao: { conta: A, chainId: 11155111, saldoWei: 1n }, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });

it('endereço vazio: pede para colar; endereço torto: explica o formato; botão desligado', () => {
  render(<AlreadyHaveContract />);
  expect(screen.getByText('Cole o endereço do contrato.')).toBeTruthy();
  expect((screen.getByText('Checar contrato') as HTMLButtonElement).disabled).toBe(true);
  type('0x12');
  expect(screen.getByText('O endereço tem 42 caracteres e começa com 0x.')).toBeTruthy();
  expect(screen.getByLabelText(/Endereço do contrato/).getAttribute('aria-invalid')).toBe('true');
});

it('sem carteira conectada: avisa e não chama checarContrato', () => {
  render(<AlreadyHaveContract />);
  type(CONTRACT);
  fireEvent.click(screen.getByText('Checar contrato'));
  expect(screen.getByText('Conecte a carteira primeiro.')).toBeTruthy();
  expect(chain.checarContrato).not.toHaveBeenCalled();
  expect(readSession().contrato).toBeUndefined();
});

it('reconhecido: grava o contrato (contrato novo zera os resultados) e chama onContrato, sem aviso', async () => {
  chain.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  connect();
  const onContract = vi.fn();
  render(<AlreadyHaveContract onContrato={onContract} />);
  type(CONTRACT);
  fireEvent.click(screen.getByText('Checar contrato'));
  await vi.waitFor(() => expect(readSession().contrato).toBe(CONTRACT));
  expect(readSession().resultados).toEqual([]);
  expect(onContract).toHaveBeenCalledWith(CONTRACT);
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

it('não reconhecido: avisa, não grava; "Continuar mesmo assim" grava', async () => {
  chain.checarContrato.mockResolvedValue({ ok: true, reconhecido: false });
  connect();
  render(<AlreadyHaveContract />);
  type(CONTRACT);
  fireEvent.click(screen.getByText('Checar contrato'));
  expect((await screen.findByRole('alert')).textContent).toContain('Este contrato não é o de referência deste site');
  expect(readSession().contrato).toBeUndefined();
  fireEvent.click(screen.getByText('Continuar mesmo assim'));
  expect(readSession().contrato).toBe(CONTRACT);
});

it('não reconhecido: trocar o endereço limpa o aviso', async () => {
  chain.checarContrato.mockResolvedValue({ ok: true, reconhecido: false });
  connect();
  render(<AlreadyHaveContract />);
  type(CONTRACT);
  fireEvent.click(screen.getByText('Checar contrato'));
  await screen.findByText('Continuar mesmo assim');
  type(OTHER);
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

it('contrato que não serve: mostra o motivo; erro de rede: mensagem própria; nada é gravado', async () => {
  chain.checarContrato.mockResolvedValueOnce({ ok: false, reconhecido: true, motivo: 'O dono é outro.' });
  connect();
  render(<AlreadyHaveContract />);
  type(CONTRACT);
  fireEvent.click(screen.getByText('Checar contrato'));
  expect((await screen.findByRole('alert')).textContent).toBe('O dono é outro.');
  chain.checarContrato.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  fireEvent.click(screen.getByText('Checar contrato'));
  await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Não consegui checar o contrato agora. Tente de novo.'));
  expect(readSession().contrato).toBeUndefined();
});
