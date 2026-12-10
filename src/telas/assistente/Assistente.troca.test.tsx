import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Assistente } from './Assistente';

const A = '0xAAAA000000000000000000000000000000000001';
const B = '0xBBBB000000000000000000000000000000000002';
const CONTRATO_A = '0x7a3F000000000000000000000000000000009c21';

const { cadeia } = vi.hoisted(() => ({
  cadeia: {
    conectar: vi.fn(), estimar: vi.fn(async () => ({ custoWei: 1n, faltaWei: 0n })), recuperarContratos: vi.fn(),
  },
}));
vi.mock('../../cadeia', () => ({ cadeia }));
vi.mock('../cadeia', () => ({ TelaPublicar: () => <p>tela publicar</p>, TelaEmitir: () => null, TelaProva: () => null }));

type F = (...a: unknown[]) => void;
let ouvintes: Record<string, F[]>;
const emitir = (e: string, ...a: unknown[]) => act(async () => { (ouvintes[e] ?? []).forEach((f) => f(...a)); });

beforeEach(() => {
  localStorage.clear();
  ouvintes = {};
  (window as unknown as { ethereum: unknown }).ethereum = {
    on: (e: string, f: F) => { (ouvintes[e] ??= []).push(f); },
    removeListener: (e: string, f: F) => { ouvintes[e] = (ouvintes[e] ?? []).filter((x) => x !== f); },
  };
  cadeia.conectar.mockResolvedValue({ conta: A, chainId: 11155111, saldoWei: 5n });
  cadeia.recuperarContratos.mockImplementation(async (c: string) => (c === A ? [CONTRATO_A] : []));
});
afterEach(() => { cleanup(); delete (window as unknown as { ethereum?: unknown }).ethereum; });

async function conectarComoA() {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/Continuar com o contrato/);
}

it('trocar de conta: a oferta de contrato da conta A some e não aparece para a B', async () => {
  await conectarComoA();
  cadeia.conectar.mockResolvedValue({ conta: B, chainId: 11155111, saldoWei: 7n });
  await emitir('accountsChanged', [B]);
  await waitFor(() => expect(cadeia.conectar).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByText('0xBBBB…0002', { exact: false })).toBeTruthy());
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
});

it('conta trocada no passo 3 volta ao passo 1 e apaga o contrato guardado', async () => {
  await conectarComoA();
  fireEvent.click(screen.getByText(/Continuar com o contrato/)); // contrato guardado, passo 4
  expect(JSON.parse(localStorage.getItem('espm.assistente.v1')!).contrato).toBe(CONTRATO_A);
  cadeia.conectar.mockResolvedValue({ conta: B, chainId: 11155111, saldoWei: 7n });
  await emitir('accountsChanged', [B]);
  await screen.findByText('1 · Conectar a carteira');
  expect(JSON.parse(localStorage.getItem('espm.assistente.v1')!).contrato).toBeUndefined();
  await waitFor(() => expect(cadeia.conectar).toHaveBeenCalledTimes(2));
});

it('lista vazia = desconectado: limpa e não refaz a conexão', async () => {
  await conectarComoA();
  await emitir('accountsChanged', []);
  await screen.findByText('Conectar MetaMask');
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(cadeia.conectar).toHaveBeenCalledTimes(1);
});

it('rede trocada para outra que não é a Sepolia mostra mensagem clara', async () => {
  await conectarComoA();
  cadeia.conectar.mockResolvedValue({ conta: A, chainId: 1, saldoWei: 5n });
  await emitir('chainChanged', '0x1');
  await screen.findByText(/outra rede/);
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
});

it('remove os ouvintes ao sair da tela', async () => {
  await conectarComoA();
  cleanup();
  expect(ouvintes.accountsChanged).toEqual([]);
  expect(ouvintes.chainChanged).toEqual([]);
});
