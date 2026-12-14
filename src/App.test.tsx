import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { save, clearSession } from './session/storage';
import { installWallet, removeWallet } from './session/walletFake';

vi.mock('./chain', async () => ({ chain: (await import('./contracts/mock')).mockChain }));

beforeEach(() => { localStorage.clear(); clearSession(); });
afterEach(cleanup);

const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
const build = (route: string) => render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>);

it.each([
  ['/', 'Certificados ESPM'],
  ['/criar', 'Criar o certificado'],
  ['/publicar', 'Publicar o contrato'],
  ['/emitir', 'Entregar aos membros'],
  ['/prova', 'Prova e kit'],
  ['/integracao', 'Mostrar no seu site'],
])('rota %s monta (h1 "%s")', (route, title) => {
  build(route);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title);
});

it('/c/:contrato/:id monta a página pública, fora da moldura de módulo', () => {
  const { container } = build(`/c/${CONTRACT}/1`);
  expect(container.innerHTML).not.toBe('');
  expect(screen.queryByRole('heading', { name: 'Sua sessão' })).toBeNull();
});

it('/integracao usa a moldura de módulo (com painel da sessão)', () => {
  build('/integracao');
  expect(screen.getByRole('heading', { name: 'Sua sessão' })).toBeTruthy();
});

it.each(['/xyz', '/criar/x', '/api'])('T08-09: %s mostra "Página não encontrada" com link para o início', (route) => {
  build(route);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Página não encontrada');
  expect(screen.getByRole('link', { name: 'Voltar ao início' }).getAttribute('href')).toBe('/');
  expect(screen.queryByText('Certificados ESPM')).toBeNull();
});

it('rotas válidas não viram "não encontrada" (a / segue sendo o início)', () => {
  build('/');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Certificados ESPM');
  expect(within(screen.getByRole('list')).getAllByRole('region')).toHaveLength(5);
});

// T08-17: a página pública e o embed não tocam na carteira (0 request, 0 ouvinte).
describe('carteira por rota', () => {
  let wallet: ReturnType<typeof installWallet>;
  beforeEach(() => {
    wallet = installWallet({ eth_accounts: [], eth_chainId: '0xaa36a7' });
    save({ conexao: { conta: CONTRACT as never, chainId: 11155111, saldoWei: 1n } });
  });
  afterEach(removeWallet);

  // /C/… (maiúscula) também abre a página pública: o Router não diferencia caixa
  it.each([`/c/${CONTRACT}/0`, `/c/${CONTRACT}/0?embed=1`, `/C/${CONTRACT}/0`])('%s: 0 request e 0 ouvinte', async (route) => {
    build(route);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(wallet.request).not.toHaveBeenCalled();
    expect(wallet.ouvintes).toEqual({});
  });

  it('controle: /publicar consulta eth_accounts e eth_chainId e escuta a carteira', async () => {
    build('/publicar');
    await waitFor(() => expect(wallet.request.mock.calls.map(([a]) => a.method).sort()).toEqual(['eth_accounts', 'eth_chainId']));
    expect(Object.keys(wallet.ouvintes).sort()).toEqual(['accountsChanged', 'chainChanged']);
  });
});
