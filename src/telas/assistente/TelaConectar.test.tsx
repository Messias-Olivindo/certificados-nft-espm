import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TelaConectar } from './TelaConectar';

const { cadeia } = vi.hoisted(() => ({ cadeia: { conectar: vi.fn(), estimar: vi.fn(), recuperarContratos: vi.fn() } }));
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
