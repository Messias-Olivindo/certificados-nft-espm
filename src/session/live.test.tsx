import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { mockChain } from '../contracts/mock';
import { readSession, clearSession } from './storage';
import { clearWalletChanged } from './wallet';
import { installWallet, removeWallet } from './walletFake';

vi.mock('../chain', async () => ({ chain: (await import('../contracts/mock')).mockChain }));

const A = '0xAAAA000000000000000000000000000000000001';
const B = '0xBBBB000000000000000000000000000000000002';
const CONTRACT_A = '0x7a3F000000000000000000000000000000009c21';
const NOTICE = 'Sua carteira ou rede mudou. Conecte de novo.';

let wallet: ReturnType<typeof installWallet>;
let connect: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  localStorage.clear(); clearSession(); clearWalletChanged();
  wallet = installWallet();
  connect = vi.spyOn(mockChain, 'conectar').mockResolvedValue({ conta: A as never, chainId: 11155111, saldoWei: 5n });
  vi.spyOn(mockChain, 'recuperarContratos').mockImplementation(async (c) => (c === A ? [CONTRACT_A as never] : []));
});
afterEach(() => { cleanup(); removeWallet(); vi.restoreAllMocks(); });

const openPanel = () => fireEvent.click(document.querySelector('button.ui-carteira')!); // o Connect mora no painel do topo, fechado ao abrir a página

async function connectAsA() {
  render(<MemoryRouter initialEntries={['/publicar']}><App /></MemoryRouter>);
  openPanel();
  fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
  fireEvent.click(await screen.findByText(/Continuar com o contrato/));
  expect(readSession().contrato).toBe(CONTRACT_A);
}

it('trocar de conta: contrato some, aviso aparece, a oferta da conta A não aparece para a B, e não reconecta sozinho', async () => {
  await connectAsA();
  connect.mockResolvedValue({ conta: B as never, chainId: 11155111, saldoWei: 7n });
  await wallet.emitir('accountsChanged', [B]);
  expect(readSession().conexao).toBeUndefined();
  expect(readSession().contrato).toBeUndefined();
  expect(screen.getByText(NOTICE)).toBeTruthy();
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(connect).toHaveBeenCalledTimes(1); // sem pop-up sem o aluno clicar
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await waitFor(() => expect(screen.getAllByText('0xBBBB…0002').length).toBeGreaterThan(0));
  expect(screen.queryByText(NOTICE)).toBeNull(); // some quando conecta
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(connect).toHaveBeenCalledTimes(2);
});

it('lista vazia = desconectado: limpa e não reconecta', async () => {
  await connectAsA();
  await wallet.emitir('accountsChanged', []);
  expect(screen.getByText('Conectar MetaMask')).toBeTruthy();
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(connect).toHaveBeenCalledTimes(1);
});

it('rede trocada para outra que não é a Sepolia: avisa e, ao conectar de novo, diz "outra rede"', async () => {
  await connectAsA();
  connect.mockResolvedValue({ conta: A as never, chainId: 1, saldoWei: 5n });
  await wallet.emitir('chainChanged', '0x1');
  expect(screen.getByText(NOTICE)).toBeTruthy();
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/outra rede/);
  expect(readSession().conexao).toBeUndefined();
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
});

it('o aviso aparece no painel do topo, em qualquer rota (também em /emitir), e o painel abre sozinho', async () => {
  render(<MemoryRouter initialEntries={['/emitir']}><App /></MemoryRouter>);
  openPanel();
  fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
  await screen.findByText('Conectar de novo');
  fireEvent.click(document.querySelector('button.ui-carteira')!); // fecha o painel
  expect(document.querySelector('button.ui-carteira')!.getAttribute('aria-expanded')).toBe('false');
  await wallet.emitir('accountsChanged', [B]);
  expect(screen.getByText(NOTICE)).toBeTruthy();
  expect(document.querySelector('button.ui-carteira')!.getAttribute('aria-expanded')).toBe('true');
});

it('arte e campos ficam quando a carteira muda', async () => {
  await connectAsA();
  act(() => { localStorage.setItem('espm.sessao.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('espm.sessao.v1')!), arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } })); });
  await wallet.emitir('accountsChanged', [B]);
  expect(readSession().arte?.cidJson).toBe('j');
});

it('remove os ouvintes ao sair da tela', async () => {
  await connectAsA();
  cleanup();
  expect(wallet.ouvintes.accountsChanged).toEqual([]);
  expect(wallet.ouvintes.chainChanged).toEqual([]);
});
