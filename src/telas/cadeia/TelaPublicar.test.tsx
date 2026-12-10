import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Endereco } from '../../contracts/tipos';

const m = vi.hoisted(() => ({ publicar: vi.fn(), estimar: vi.fn() }));
vi.mock('../../cadeia', () => ({
  cadeia: { publicar: m.publicar, estimar: m.estimar, linkExplorador: (a: string, t: string) => `https://x/${t}/${a}` },
}));
vi.mock('../../cadeia/rede', async (orig) => {
  const o = await orig<typeof import('../../cadeia/rede')>();
  return { ...o, REDE: { ...o.REDE, nome: 'Rede-Do-Teste' } };
});
import { TelaPublicar } from './TelaPublicar';

const C = ('0x' + '1'.repeat(40)) as Endereco;
const botao = () => screen.getByRole('button', { name: /Publicar|Publicando/ }) as HTMLButtonElement;

beforeEach(() => { m.publicar.mockReset(); m.estimar.mockReset(); m.estimar.mockResolvedValue({ custoWei: 1_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n }); localStorage.clear(); });
afterEach(cleanup);

it('mostra o custo e o que falta com link do faucet', async () => {
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  expect(await screen.findByText(/Faltam 0.002 ETH/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'faucet' }).getAttribute('href')).toMatch(/faucet/);
});

it('D5: o nome da rede vem de REDE.nome, sem "dinheiro de teste" escrito à mão', async () => {
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  expect(await screen.findByText(/\(Rede-Do-Teste\)/)).toBeTruthy();
  expect(screen.queryByText(/dinheiro de teste/)).toBeNull();
});

it('dois cliques publicam UMA vez; recusa devolve o botão com mensagem em português', async () => {
  let rejeitar!: (e: unknown) => void;
  m.publicar.mockImplementation(() => new Promise((_, rej) => { rejeitar = rej; }));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.click(botao());
  fireEvent.click(botao());
  expect(m.publicar).toHaveBeenCalledTimes(1);
  expect(botao().disabled).toBe(true);
  await act(async () => rejeitar(Object.assign(new Error('x'), { code: 4001 })));
  expect(screen.getByText(/Você recusou o pedido na MetaMask. Nada foi publicado/)).toBeTruthy();
  expect(botao().disabled).toBe(false);
});

it('D2: trocar de passo com a MetaMask aberta e voltar: botão travado, publicar chamado 1 vez; libera quando acaba', async () => {
  let rejeitar!: (e: unknown) => void;
  m.publicar.mockImplementation(() => new Promise((_, rej) => { rejeitar = rej; }));
  const { unmount } = render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.click(botao());
  unmount();
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  expect(botao().disabled).toBe(true);
  expect(screen.getByText(/Publicação em andamento: confirme ou recuse na MetaMask/)).toBeTruthy();
  fireEvent.click(botao());
  expect(m.publicar).toHaveBeenCalledTimes(1);
  await act(async () => rejeitar(Object.assign(new Error('x'), { code: 4001 })));
  expect(botao().disabled).toBe(false);
});

it('depois de publicado: mostra endereço, trava o Publicar e só libera por "Publicar outro"', () => {
  render(<TelaPublicar estado={{ contrato: C, resultados: [] }} atualizar={vi.fn()} />);
  expect(screen.getByText(C)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Publicar$/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Publicar outro/ }));
  expect(botao().disabled).toBe(false);
});

it('guarda o nome da equipe no localStorage (espm.equipe)', () => {
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Nome da equipe/), { target: { value: 'EQ-01' } });
  expect(localStorage.getItem('espm.equipe')).toBe('EQ-01');
});
