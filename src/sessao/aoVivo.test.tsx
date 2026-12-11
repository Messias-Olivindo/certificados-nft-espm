import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { cadeiaMock } from '../contracts/mock';
import { lerSessao, limparSessao } from './armazenamento';
import { limparCarteiraMudou } from './carteira';
import { instalarCarteira, removerCarteira } from './carteiraFalsa';

vi.mock('../cadeia', async () => ({ cadeia: (await import('../contracts/mock')).cadeiaMock }));

const A = '0xAAAA000000000000000000000000000000000001';
const B = '0xBBBB000000000000000000000000000000000002';
const CONTRATO_A = '0x7a3F000000000000000000000000000000009c21';
const AVISO = 'Sua carteira ou rede mudou. Conecte de novo.';

let carteira: ReturnType<typeof instalarCarteira>;
let conectar: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  localStorage.clear(); limparSessao(); limparCarteiraMudou();
  carteira = instalarCarteira();
  conectar = vi.spyOn(cadeiaMock, 'conectar').mockResolvedValue({ conta: A as never, chainId: 11155111, saldoWei: 5n });
  vi.spyOn(cadeiaMock, 'recuperarContratos').mockImplementation(async (c) => (c === A ? [CONTRATO_A as never] : []));
});
afterEach(() => { cleanup(); removerCarteira(); vi.restoreAllMocks(); });

async function conectarComoA() {
  render(<MemoryRouter initialEntries={['/publicar']}><App /></MemoryRouter>);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByText(/Continuar com o contrato/));
  expect(lerSessao().contrato).toBe(CONTRATO_A);
}

it('trocar de conta: contrato some, aviso aparece, a oferta da conta A não aparece para a B, e não reconecta sozinho', async () => {
  await conectarComoA();
  conectar.mockResolvedValue({ conta: B as never, chainId: 11155111, saldoWei: 7n });
  await carteira.emitir('accountsChanged', [B]);
  expect(lerSessao().conexao).toBeUndefined();
  expect(lerSessao().contrato).toBeUndefined();
  expect(screen.getByText(AVISO)).toBeTruthy();
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(conectar).toHaveBeenCalledTimes(1); // sem pop-up sem o aluno clicar
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await waitFor(() => expect(screen.getAllByText('0xBBBB…0002').length).toBeGreaterThan(0));
  expect(screen.queryByText(AVISO)).toBeNull(); // some quando conecta
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(conectar).toHaveBeenCalledTimes(2);
});

it('lista vazia = desconectado: limpa e não reconecta', async () => {
  await conectarComoA();
  await carteira.emitir('accountsChanged', []);
  expect(screen.getByText('Conectar MetaMask')).toBeTruthy();
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
  expect(conectar).toHaveBeenCalledTimes(1);
});

it('rede trocada para outra que não é a Sepolia: avisa e, ao conectar de novo, diz "outra rede"', async () => {
  await conectarComoA();
  conectar.mockResolvedValue({ conta: A as never, chainId: 1, saldoWei: 5n });
  await carteira.emitir('chainChanged', '0x1');
  expect(screen.getByText(AVISO)).toBeTruthy();
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/outra rede/);
  expect(lerSessao().conexao).toBeUndefined();
  expect(screen.queryByText(/Continuar com o contrato/)).toBeNull();
});

it('o aviso aparece onde o Conectar estiver (também em /emitir)', async () => {
  render(<MemoryRouter initialEntries={['/emitir']}><App /></MemoryRouter>);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  await carteira.emitir('accountsChanged', [B]);
  expect(screen.getByText(AVISO)).toBeTruthy();
});

it('arte e campos ficam quando a carteira muda', async () => {
  await conectarComoA();
  act(() => { localStorage.setItem('espm.sessao.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('espm.sessao.v1')!), arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } })); });
  await carteira.emitir('accountsChanged', [B]);
  expect(lerSessao().arte?.cidJson).toBe('j');
});

it('remove os ouvintes ao sair da tela', async () => {
  await conectarComoA();
  cleanup();
  expect(carteira.ouvintes.accountsChanged).toEqual([]);
  expect(carteira.ouvintes.chainChanged).toEqual([]);
});
