import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TelaConectar } from './TelaConectar';

const { cadeia } = vi.hoisted(() => ({ cadeia: { conectar: vi.fn(), estimar: vi.fn(), recuperarContratos: vi.fn(), checarContrato: vi.fn() } }));
vi.mock('../../cadeia', () => ({ cadeia }));

const CONEXAO = { conta: '0xAAAA000000000000000000000000000000000001', chainId: 11155111, saldoWei: 5n };
beforeEach(() => { cadeia.conectar.mockResolvedValue(CONEXAO); cadeia.estimar.mockResolvedValue({ custoWei: 1n, faltaWei: 0n }); cadeia.recuperarContratos.mockResolvedValue([]); });
afterEach(cleanup);

async function clicar() {
  render(<TelaConectar estado={{ resultados: [] }} atualizar={vi.fn()} onContinuar={vi.fn()} onContrato={vi.fn()} refazer={false} onRefeito={vi.fn()} />);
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
});

it('erro ao calcular o custo não parece falha de conexão', async () => {
  cadeia.estimar.mockRejectedValue(new Error('execution reverted'));
  const alerta = await clicar();
  expect(alerta.textContent).toBe('Conectei, mas não consegui calcular o custo. Tente de novo.');
});

const GUARDADO = '0x7a3F000000000000000000000000000000009c21';
const AVISO = 'O contrato guardado neste navegador não é desta carteira e foi descartado.';

async function conectarComContrato() {
  const atualizar = vi.fn();
  render(<TelaConectar estado={{ contrato: GUARDADO, resultados: [] }} atualizar={atualizar} onContinuar={vi.fn()} onContrato={vi.fn()} refazer={false} onRefeito={vi.fn()} />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await waitFor(() => expect(cadeia.recuperarContratos).toHaveBeenCalled());
  return atualizar;
}

it('contrato guardado que não é desta carteira: é descartado e o aviso aparece', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  const atualizar = await conectarComContrato();
  expect(cadeia.checarContrato).toHaveBeenCalledWith(GUARDADO);
  expect(atualizar).toHaveBeenCalledWith({ contrato: undefined, resultados: [] });
  expect((await screen.findByRole('status')).textContent).toBe(AVISO);
});

it('contrato guardado que é desta carteira: fica, sem aviso', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  const atualizar = await conectarComContrato();
  expect(atualizar).not.toHaveBeenCalledWith(expect.objectContaining({ contrato: undefined }));
  expect(screen.queryByText(AVISO)).toBeNull();
});

it('checagem que falha por rede não é veredito: o contrato fica', async () => {
  cadeia.checarContrato.mockRejectedValue(new TypeError('Failed to fetch'));
  const atualizar = await conectarComContrato();
  expect(atualizar).not.toHaveBeenCalledWith(expect.objectContaining({ contrato: undefined }));
  expect(screen.queryByText(AVISO)).toBeNull();
});
