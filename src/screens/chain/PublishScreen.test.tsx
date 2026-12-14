import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Address } from '../../contracts/types';

const m = vi.hoisted(() => ({ publicar: vi.fn(), estimar: vi.fn() }));
vi.mock('../../chain', () => ({
  chain: { publicar: m.publicar, estimar: m.estimar, linkExplorador: (a: string, t: string) => `https://x/${t}/${a}` },
}));
vi.mock('../../chain/network', async (orig) => {
  const o = await orig<typeof import('../../chain/network')>();
  return { ...o, NETWORK: { ...o.NETWORK, nome: 'Rede-Do-Teste' } };
});
import { PublishScreen } from './PublishScreen';

const C = ('0x' + '1'.repeat(40)) as Address;
const button = () => screen.getByRole('button', { name: /Publicar|Publicando/ }) as HTMLButtonElement;
const withoutMissing = { custoWei: 1_000_000_000_000_000n, faltaWei: 0n };

beforeEach(() => { m.publicar.mockReset(); m.estimar.mockReset(); m.estimar.mockResolvedValue({ custoWei: 1_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n }); localStorage.clear(); });
afterEach(cleanup);

it('mostra o custo e o que falta com link do faucet', async () => {
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  expect(await screen.findByText(/Faltam 0.002 ETH/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'faucet' }).getAttribute('href')).toMatch(/faucet/);
});

it('D5: o nome da rede vem de REDE.nome, sem "dinheiro de teste" escrito à mão', async () => {
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  expect(await screen.findByText(/\(Rede-Do-Teste\)/)).toBeTruthy();
  expect(screen.queryByText(/dinheiro de teste/)).toBeNull();
});

it('dois cliques publicam UMA vez; recusa devolve o botão com mensagem em português', async () => {
  m.estimar.mockResolvedValue(withoutMissing); // com falta de saldo o botão já nasce travado (item 4a)
  let reject!: (e: unknown) => void;
  m.publicar.mockImplementation(() => new Promise((_, rej) => { reject = rej; }));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.click(button());
  fireEvent.click(button());
  expect(m.publicar).toHaveBeenCalledTimes(1);
  expect(button().disabled).toBe(true);
  await act(async () => reject(Object.assign(new Error('x'), { code: 4001 })));
  expect(screen.getByText(/Você recusou o pedido na MetaMask. Nada foi publicado/)).toBeTruthy();
  expect(button().disabled).toBe(false);
});

it('D2: trocar de passo com a MetaMask aberta e voltar: botão travado, publicar chamado 1 vez; libera quando acaba', async () => {
  m.estimar.mockResolvedValue(withoutMissing); // com falta de saldo o botão já nasce travado (item 4a)
  let reject!: (e: unknown) => void;
  m.publicar.mockImplementation(() => new Promise((_, rej) => { reject = rej; }));
  const { unmount } = render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.click(button());
  unmount();
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  expect(button().disabled).toBe(true);
  expect(screen.getByText(/Publicação em andamento: confirme ou recuse na MetaMask/)).toBeTruthy();
  fireEvent.click(button());
  expect(m.publicar).toHaveBeenCalledTimes(1);
  await act(async () => reject(Object.assign(new Error('x'), { code: 4001 })));
  expect(button().disabled).toBe(false);
});

it('depois de publicado: mostra endereço, trava o Publicar e só libera por "Publicar outro"', () => {
  render(<PublishScreen state={{ contrato: C, resultados: [] }} update={vi.fn()} />);
  expect(screen.getByText(C)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Publicar$/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Publicar outro/ }));
  expect(button().disabled).toBe(false);
});

it('guarda o nome da equipe no localStorage (espm.equipe)', () => {
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Nome da equipe/), { target: { value: 'EQ-01' } });
  expect(localStorage.getItem('espm.equipe')).toBe('EQ-01');
});

// ---------- T-10 item 7 ----------
it('o botão principal é "Publicar meu contrato" (1 principal, nenhum <button> cru); com Publicar outro vira secundário', () => {
  const { container, rerender } = render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Publicar meu contrato' }).className).toContain('botao-principal');
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
  expect([...container.querySelectorAll('button')].every((b) => b.classList.contains('botao'))).toBe(true);
  // publicado: "Publicar outro contrato" é secundário (o principal da página é o link do módulo)
  rerender(<PublishScreen state={{ contrato: C, resultados: [] }} update={vi.fn()} />);
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Publicar outro contrato' }).className).not.toContain('botao-principal');
  // "publicar outro" aberto: já existe contrato, então o principal da página continua sendo o link; este botão é secundário
  fireEvent.click(screen.getByRole('button', { name: 'Publicar outro contrato' }));
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Publicar meu contrato' })).toBeTruthy();
});

it('saldo curto antes de publicar: diz quanto falta e dá o link do faucet como próximo passo', async () => {
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  const notice = (await screen.findByText(/Faltam 0.002 ETH/)).closest('[role=alert]')!;
  expect(notice.textContent).toMatch(/Próximo passo: pegue no faucet e volte/);
});

it('recusa na MetaMask: "Próximo passo" manda clicar de novo em Publicar meu contrato', async () => {
  m.estimar.mockResolvedValue(withoutMissing);
  m.publicar.mockRejectedValue(Object.assign(new Error('x'), { code: 4001 }));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.click(button());
  const notice = (await screen.findByText(/Você recusou o pedido na MetaMask/)).closest('[role=alert]')!;
  expect(notice.textContent).toMatch(/Próximo passo: clique de novo em "Publicar meu contrato"/);
});

it('erro de rede ao publicar: "Próximo passo" manda conferir a internet e o Etherscan antes de clicar de novo', async () => {
  m.estimar.mockResolvedValue(withoutMissing);
  m.publicar.mockRejectedValue(new TypeError('Failed to fetch'));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.click(button());
  const notice = (await screen.findByText(/Não consegui falar com a rede/)).closest('[role=alert]')!;
  expect(notice.textContent).toMatch(/Próximo passo: confira a sua internet, veja no Etherscan/);
});

it('saldo insuficiente ao publicar: mostra quanto falta (estimar de novo) e o link do faucet', async () => {
  m.estimar.mockResolvedValueOnce(withoutMissing).mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 1_500_000_000_000_000n });
  m.publicar.mockRejectedValue(Object.assign(new Error('The total cost exceeds the balance of the account.'), { name: 'InsufficientFundsError' }));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  await screen.findByText(/Custo estimado/);
  fireEvent.click(button());
  const notice = (await screen.findByText(/não tem SepoliaETH suficiente/)).closest('[role=alert]') as HTMLElement;
  expect(notice.textContent).toContain('0.0015 ETH');
  expect(notice.querySelector('a')!.getAttribute('href')).toMatch(/faucet/);
  expect(button().disabled).toBe(false); // o botão volta mesmo se a estimativa demorar
});

it('uma recusa não prende o botão: ele destrava antes de a mensagem aparecer', async () => {
  m.estimar.mockResolvedValue(withoutMissing);
  m.publicar.mockRejectedValue(Object.assign(new Error('x'), { code: 4001 }));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.click(button());
  await screen.findByText(/Você recusou/);
  expect(button().disabled).toBe(false);
});

// ---------- T-10 volta 1, item 4a: saldo ----------
const MISSING = { custoWei: 1_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n };

it('4a: falta saldo → "Publicar meu contrato" desabilitado, com o motivo ao lado ligado por aria-describedby, e publicar nunca é chamado', async () => {
  m.estimar.mockResolvedValue(MISSING);
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  await screen.findByText(/Faltam 0.002 ETH/);
  expect(button().disabled).toBe(true);
  const reason = screen.getByText(/Sem SepoliaETH suficiente para a taxa/);
  expect(button().getAttribute('aria-describedby')).toBe(reason.id);
  expect(button().parentElement).toBe(reason.parentElement);
  fireEvent.click(button());
  expect(m.publicar).not.toHaveBeenCalled();
});

it('4a: saldo = custo (faltaWei 0) → botão habilitado, sem aviso de falta', async () => {
  m.estimar.mockResolvedValue(withoutMissing);
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  await screen.findByText(/Custo estimado/);
  expect(button().disabled).toBe(false);
  expect(screen.queryByText(/Faltam/)).toBeNull();
  expect(screen.queryByText(/Sem SepoliaETH suficiente para a taxa/)).toBeNull();
});

it('4a: "Conferir meu saldo de novo" refaz a estimativa e, com o saldo coberto, habilita o botão (e continua só 1 principal)', async () => {
  m.estimar.mockResolvedValueOnce(MISSING).mockResolvedValue(withoutMissing);
  const { container } = render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  await screen.findByText(/Faltam 0.002 ETH/);
  expect(button().disabled).toBe(true);
  const again = screen.getByRole('button', { name: 'Conferir meu saldo de novo' });
  expect(again.className).not.toContain('botao-principal');
  fireEvent.click(again);
  await waitFor(() => expect(button().disabled).toBe(false));
  expect(m.estimar).toHaveBeenCalledTimes(2);
  expect(m.estimar).toHaveBeenLastCalledWith('publicar');
  expect(screen.queryByText(/Faltam/)).toBeNull();
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
});

it('4a: a estimativa falha → o botão NÃO trava (a MetaMask mostra o valor); falhar ao reconferir também destrava', async () => {
  m.estimar.mockRejectedValue(new Error('rpc fora'));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  await screen.findByText(/Não consegui estimar o custo/);
  expect(button().disabled).toBe(false);
  cleanup();
  m.estimar.mockReset();
  m.estimar.mockResolvedValueOnce(MISSING).mockRejectedValue(new Error('rpc fora'));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  await screen.findByText(/Faltam 0.002 ETH/);
  fireEvent.click(screen.getByRole('button', { name: 'Conferir meu saldo de novo' }));
  await screen.findByText(/Não consegui estimar o custo/);
  expect(button().disabled).toBe(false);
});

// ---------- T-10 volta 1, item 5a ----------
it('5a: MetaMask em outra rede ao publicar → cita a rede (REDE.nome), diz que nada foi publicado e manda trocar a rede', async () => {
  m.estimar.mockResolvedValue(withoutMissing);
  m.publicar.mockRejectedValue(new Error('A MetaMask está em outra rede. Este site só funciona na Rede-Do-Teste: aceite a troca de rede na MetaMask e clique em conectar de novo.'));
  render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
  fireEvent.click(button());
  const notice = (await screen.findByText(/Este site só funciona na Rede-Do-Teste\. Nada foi publicado\./)).closest('[role=alert]')!;
  expect(notice.textContent).toMatch(/Próximo passo: abra a MetaMask, escolha a rede Rede-Do-Teste e clique de novo em "Publicar meu contrato"/);
  expect(notice.textContent).not.toMatch(/Etherscan/);
});

// ---------- T-10 volta 2, item 7: recarregar em /publicar ----------
const connection = (account = '0x' + '2'.repeat(40)) => ({ conta: account as Address, chainId: 11155111, saldoWei: 5n });

it('item 7: sem conexão a estimativa falha; quando a conexão chega, estima de novo (sem esperar a nova tentativa), o custo aparece e o aviso some', async () => {
  vi.useFakeTimers(); // o tempo não anda: só a mudança da conexão pode disparar o 2º estimar
  try {
    m.estimar.mockRejectedValueOnce(new Error('Conecte a MetaMask primeiro.')).mockResolvedValue(withoutMissing);
    const { rerender } = render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText(/Não consegui estimar o custo/)).toBeTruthy();
    rerender(<PublishScreen state={{ resultados: [], conexao: connection() }} update={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText(/Custo estimado/)).toBeTruthy();
    expect(screen.queryByText(/Não consegui estimar o custo/)).toBeNull();
  } finally { vi.useRealTimers(); }
});

it('item 7: conexão já gravada, mas a cadeia ainda sem conta no 1º estimar (carteira.ts reconfirma depois): a nova tentativa mostra o custo', async () => {
  m.estimar.mockRejectedValueOnce(new Error('Conecte a MetaMask primeiro.')).mockResolvedValue(withoutMissing);
  render(<PublishScreen state={{ resultados: [], conexao: connection() }} update={vi.fn()} />);
  await screen.findByText(/Não consegui estimar o custo/);
  expect(await screen.findByText(/Custo estimado/, undefined, { timeout: 2000 })).toBeTruthy();
  expect(screen.queryByText(/Não consegui estimar o custo/)).toBeNull();
  expect(m.estimar).toHaveBeenCalledTimes(2);
});

it('item 7: estimativa que continua falhando para de tentar (3 novas tentativas) e o aviso fica', async () => {
  vi.useFakeTimers();
  try {
    m.estimar.mockRejectedValue(new Error('rpc fora'));
    render(<PublishScreen state={{ resultados: [] }} update={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(m.estimar).toHaveBeenCalledTimes(4);
    expect(screen.getByText(/Não consegui estimar o custo/)).toBeTruthy();
  } finally { vi.useRealTimers(); }
});
