import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gravar, lerSessao, limparSessao } from '../../sessao/armazenamento';
import { JaTenhoContrato } from './JaTenhoContrato';

const { cadeia } = vi.hoisted(() => ({ cadeia: { checarContrato: vi.fn() } }));
vi.mock('../../cadeia', () => ({ cadeia }));

const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
const OUTRO = '0x51bE0000000000000000000000000000000004aa';
const A = '0xAAAA000000000000000000000000000000000001';
beforeEach(() => { localStorage.clear(); limparSessao(); cadeia.checarContrato.mockReset(); });
afterEach(cleanup);

const digitar = (v: string) => fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: v } });
const conectar = () => gravar({ conexao: { conta: A, chainId: 11155111, saldoWei: 1n }, resultados: [{ membro: A, status: 'emitido', tokenId: 1n }] });

it('endereço vazio: pede para colar; endereço torto: explica o formato; botão desligado', () => {
  render(<JaTenhoContrato />);
  expect(screen.getByText('Cole o endereço do contrato.')).toBeTruthy();
  expect((screen.getByText('Checar contrato') as HTMLButtonElement).disabled).toBe(true);
  digitar('0x12');
  expect(screen.getByText('O endereço tem 42 caracteres e começa com 0x.')).toBeTruthy();
  expect(screen.getByLabelText(/Endereço do contrato/).getAttribute('aria-invalid')).toBe('true');
});

it('sem carteira conectada: avisa e não chama checarContrato', () => {
  render(<JaTenhoContrato />);
  digitar(CONTRATO);
  fireEvent.click(screen.getByText('Checar contrato'));
  expect(screen.getByText('Conecte a carteira primeiro.')).toBeTruthy();
  expect(cadeia.checarContrato).not.toHaveBeenCalled();
  expect(lerSessao().contrato).toBeUndefined();
});

it('reconhecido: grava o contrato (contrato novo zera os resultados) e chama onContrato, sem aviso', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  conectar();
  const onContrato = vi.fn();
  render(<JaTenhoContrato onContrato={onContrato} />);
  digitar(CONTRATO);
  fireEvent.click(screen.getByText('Checar contrato'));
  await vi.waitFor(() => expect(lerSessao().contrato).toBe(CONTRATO));
  expect(lerSessao().resultados).toEqual([]);
  expect(onContrato).toHaveBeenCalledWith(CONTRATO);
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

it('não reconhecido: avisa, não grava; "Continuar mesmo assim" grava', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: false });
  conectar();
  render(<JaTenhoContrato />);
  digitar(CONTRATO);
  fireEvent.click(screen.getByText('Checar contrato'));
  expect((await screen.findByRole('alert')).textContent).toContain('Este contrato não é o de referência deste site');
  expect(lerSessao().contrato).toBeUndefined();
  fireEvent.click(screen.getByText('Continuar mesmo assim'));
  expect(lerSessao().contrato).toBe(CONTRATO);
});

it('não reconhecido: trocar o endereço limpa o aviso', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: false });
  conectar();
  render(<JaTenhoContrato />);
  digitar(CONTRATO);
  fireEvent.click(screen.getByText('Checar contrato'));
  await screen.findByText('Continuar mesmo assim');
  digitar(OUTRO);
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

it('contrato que não serve: mostra o motivo; erro de rede: mensagem própria; nada é gravado', async () => {
  cadeia.checarContrato.mockResolvedValueOnce({ ok: false, reconhecido: true, motivo: 'O dono é outro.' });
  conectar();
  render(<JaTenhoContrato />);
  digitar(CONTRATO);
  fireEvent.click(screen.getByText('Checar contrato'));
  expect((await screen.findByRole('alert')).textContent).toBe('O dono é outro.');
  cadeia.checarContrato.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  fireEvent.click(screen.getByText('Checar contrato'));
  await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Não consegui checar o contrato agora. Tente de novo.'));
  expect(lerSessao().contrato).toBeUndefined();
});
