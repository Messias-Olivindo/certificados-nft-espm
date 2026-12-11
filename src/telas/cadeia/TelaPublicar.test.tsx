import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
const semFalta = { custoWei: 1_000_000_000_000_000n, faltaWei: 0n };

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
  m.estimar.mockResolvedValue(semFalta); // com falta de saldo o botão já nasce travado (item 4a)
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
  m.estimar.mockResolvedValue(semFalta); // com falta de saldo o botão já nasce travado (item 4a)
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

// ---------- T-10 item 7 ----------
it('o botão principal é "Publicar meu contrato" (1 principal, nenhum <button> cru); com Publicar outro vira secundário', () => {
  const { container, rerender } = render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Publicar meu contrato' }).className).toContain('botao-principal');
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
  expect([...container.querySelectorAll('button')].every((b) => b.classList.contains('botao'))).toBe(true);
  // publicado: "Publicar outro contrato" é secundário (o principal da página é o link do módulo)
  rerender(<TelaPublicar estado={{ contrato: C, resultados: [] }} atualizar={vi.fn()} />);
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Publicar outro contrato' }).className).not.toContain('botao-principal');
  // "publicar outro" aberto: já existe contrato, então o principal da página continua sendo o link; este botão é secundário
  fireEvent.click(screen.getByRole('button', { name: 'Publicar outro contrato' }));
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Publicar meu contrato' })).toBeTruthy();
});

it('saldo curto antes de publicar: diz quanto falta e dá o link do faucet como próximo passo', async () => {
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  const aviso = (await screen.findByText(/Faltam 0.002 ETH/)).closest('[role=alert]')!;
  expect(aviso.textContent).toMatch(/Próximo passo: pegue no faucet e volte/);
});

it('recusa na MetaMask: "Próximo passo" manda clicar de novo em Publicar meu contrato', async () => {
  m.estimar.mockResolvedValue(semFalta);
  m.publicar.mockRejectedValue(Object.assign(new Error('x'), { code: 4001 }));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.click(botao());
  const aviso = (await screen.findByText(/Você recusou o pedido na MetaMask/)).closest('[role=alert]')!;
  expect(aviso.textContent).toMatch(/Próximo passo: clique de novo em "Publicar meu contrato"/);
});

it('erro de rede ao publicar: "Próximo passo" manda conferir a internet e o Etherscan antes de clicar de novo', async () => {
  m.estimar.mockResolvedValue(semFalta);
  m.publicar.mockRejectedValue(new TypeError('Failed to fetch'));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.click(botao());
  const aviso = (await screen.findByText(/Não consegui falar com a rede/)).closest('[role=alert]')!;
  expect(aviso.textContent).toMatch(/Próximo passo: confira a sua internet, veja no Etherscan/);
});

it('saldo insuficiente ao publicar: mostra quanto falta (estimar de novo) e o link do faucet', async () => {
  m.estimar.mockResolvedValueOnce(semFalta).mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 1_500_000_000_000_000n });
  m.publicar.mockRejectedValue(Object.assign(new Error('The total cost exceeds the balance of the account.'), { name: 'InsufficientFundsError' }));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  await screen.findByText(/Custo estimado/);
  fireEvent.click(botao());
  const aviso = (await screen.findByText(/não tem SepoliaETH suficiente/)).closest('[role=alert]') as HTMLElement;
  expect(aviso.textContent).toContain('0.0015 ETH');
  expect(aviso.querySelector('a')!.getAttribute('href')).toMatch(/faucet/);
  expect(botao().disabled).toBe(false); // o botão volta mesmo se a estimativa demorar
});

it('uma recusa não prende o botão: ele destrava antes de a mensagem aparecer', async () => {
  m.estimar.mockResolvedValue(semFalta);
  m.publicar.mockRejectedValue(Object.assign(new Error('x'), { code: 4001 }));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.click(botao());
  await screen.findByText(/Você recusou/);
  expect(botao().disabled).toBe(false);
});

// ---------- T-10 volta 1, item 4a: saldo ----------
const FALTA = { custoWei: 1_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n };

it('4a: falta saldo → "Publicar meu contrato" desabilitado, com o motivo ao lado ligado por aria-describedby, e publicar nunca é chamado', async () => {
  m.estimar.mockResolvedValue(FALTA);
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  await screen.findByText(/Faltam 0.002 ETH/);
  expect(botao().disabled).toBe(true);
  const motivo = screen.getByText(/Sem SepoliaETH suficiente para a taxa/);
  expect(botao().getAttribute('aria-describedby')).toBe(motivo.id);
  expect(botao().parentElement).toBe(motivo.parentElement);
  fireEvent.click(botao());
  expect(m.publicar).not.toHaveBeenCalled();
});

it('4a: saldo = custo (faltaWei 0) → botão habilitado, sem aviso de falta', async () => {
  m.estimar.mockResolvedValue(semFalta);
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  await screen.findByText(/Custo estimado/);
  expect(botao().disabled).toBe(false);
  expect(screen.queryByText(/Faltam/)).toBeNull();
  expect(screen.queryByText(/Sem SepoliaETH suficiente para a taxa/)).toBeNull();
});

it('4a: "Conferir meu saldo de novo" refaz a estimativa e, com o saldo coberto, habilita o botão (e continua só 1 principal)', async () => {
  m.estimar.mockResolvedValueOnce(FALTA).mockResolvedValue(semFalta);
  const { container } = render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  await screen.findByText(/Faltam 0.002 ETH/);
  expect(botao().disabled).toBe(true);
  const de_novo = screen.getByRole('button', { name: 'Conferir meu saldo de novo' });
  expect(de_novo.className).not.toContain('botao-principal');
  fireEvent.click(de_novo);
  await waitFor(() => expect(botao().disabled).toBe(false));
  expect(m.estimar).toHaveBeenCalledTimes(2);
  expect(m.estimar).toHaveBeenLastCalledWith('publicar');
  expect(screen.queryByText(/Faltam/)).toBeNull();
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
});

it('4a: a estimativa falha → o botão NÃO trava (a MetaMask mostra o valor); falhar ao reconferir também destrava', async () => {
  m.estimar.mockRejectedValue(new Error('rpc fora'));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  await screen.findByText(/Não consegui estimar o custo/);
  expect(botao().disabled).toBe(false);
  cleanup();
  m.estimar.mockReset();
  m.estimar.mockResolvedValueOnce(FALTA).mockRejectedValue(new Error('rpc fora'));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  await screen.findByText(/Faltam 0.002 ETH/);
  fireEvent.click(screen.getByRole('button', { name: 'Conferir meu saldo de novo' }));
  await screen.findByText(/Não consegui estimar o custo/);
  expect(botao().disabled).toBe(false);
});

// ---------- T-10 volta 1, item 5a ----------
it('5a: MetaMask em outra rede ao publicar → cita a rede (REDE.nome), diz que nada foi publicado e manda trocar a rede', async () => {
  m.estimar.mockResolvedValue(semFalta);
  m.publicar.mockRejectedValue(new Error('A MetaMask está em outra rede. Este site só funciona na Rede-Do-Teste: aceite a troca de rede na MetaMask e clique em conectar de novo.'));
  render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
  fireEvent.click(botao());
  const aviso = (await screen.findByText(/Este site só funciona na Rede-Do-Teste\. Nada foi publicado\./)).closest('[role=alert]')!;
  expect(aviso.textContent).toMatch(/Próximo passo: abra a MetaMask, escolha a rede Rede-Do-Teste e clique de novo em "Publicar meu contrato"/);
  expect(aviso.textContent).not.toMatch(/Etherscan/);
});

// ---------- T-10 volta 2, item 7: recarregar em /publicar ----------
const conexao = (conta = '0x' + '2'.repeat(40)) => ({ conta: conta as Endereco, chainId: 11155111, saldoWei: 5n });

it('item 7: sem conexão a estimativa falha; quando a conexão chega, estima de novo (sem esperar a nova tentativa), o custo aparece e o aviso some', async () => {
  vi.useFakeTimers(); // o tempo não anda: só a mudança da conexão pode disparar o 2º estimar
  try {
    m.estimar.mockRejectedValueOnce(new Error('Conecte a MetaMask primeiro.')).mockResolvedValue(semFalta);
    const { rerender } = render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText(/Não consegui estimar o custo/)).toBeTruthy();
    rerender(<TelaPublicar estado={{ resultados: [], conexao: conexao() }} atualizar={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText(/Custo estimado/)).toBeTruthy();
    expect(screen.queryByText(/Não consegui estimar o custo/)).toBeNull();
  } finally { vi.useRealTimers(); }
});

it('item 7: conexão já gravada, mas a cadeia ainda sem conta no 1º estimar (carteira.ts reconfirma depois): a nova tentativa mostra o custo', async () => {
  m.estimar.mockRejectedValueOnce(new Error('Conecte a MetaMask primeiro.')).mockResolvedValue(semFalta);
  render(<TelaPublicar estado={{ resultados: [], conexao: conexao() }} atualizar={vi.fn()} />);
  await screen.findByText(/Não consegui estimar o custo/);
  expect(await screen.findByText(/Custo estimado/, undefined, { timeout: 2000 })).toBeTruthy();
  expect(screen.queryByText(/Não consegui estimar o custo/)).toBeNull();
  expect(m.estimar).toHaveBeenCalledTimes(2);
});

it('item 7: estimativa que continua falhando para de tentar (3 novas tentativas) e o aviso fica', async () => {
  vi.useFakeTimers();
  try {
    m.estimar.mockRejectedValue(new Error('rpc fora'));
    render(<TelaPublicar estado={{ resultados: [] }} atualizar={vi.fn()} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(m.estimar).toHaveBeenCalledTimes(4);
    expect(screen.getByText(/Não consegui estimar o custo/)).toBeTruthy();
  } finally { vi.useRealTimers(); }
});
