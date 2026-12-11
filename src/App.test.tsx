import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { gravar, limparSessao } from './sessao/armazenamento';
import { instalarCarteira, removerCarteira } from './sessao/carteiraFalsa';

vi.mock('./cadeia', async () => ({ cadeia: (await import('./contracts/mock')).cadeiaMock }));

beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(cleanup);

const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
const montar = (rota: string) => render(<MemoryRouter initialEntries={[rota]}><App /></MemoryRouter>);

it.each([
  ['/', 'Certificados ESPM'],
  ['/criar', 'Criar o certificado'],
  ['/publicar', 'Publicar o contrato'],
  ['/emitir', 'Entregar aos membros'],
  ['/prova', 'Prova e kit'],
  ['/integracao', 'Levar para o seu sistema'],
])('rota %s monta (h1 "%s")', (rota, titulo) => {
  montar(rota);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(titulo);
});

it('/c/:contrato/:id monta a página pública, fora da moldura de módulo', () => {
  const { container } = montar(`/c/${CONTRATO}/1`);
  expect(container.innerHTML).not.toBe('');
  expect(screen.queryByRole('heading', { name: 'Sua sessão' })).toBeNull();
});

it('/integracao fica fora da moldura de módulo (sem painel da sessão)', () => {
  montar('/integracao');
  expect(screen.queryByRole('heading', { name: 'Sua sessão' })).toBeNull();
});

it.each(['/xyz', '/criar/x', '/api'])('T08-09: %s mostra "Página não encontrada" com link para o início', (rota) => {
  montar(rota);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Página não encontrada');
  expect(screen.getByRole('link', { name: 'Voltar ao início' }).getAttribute('href')).toBe('/');
  expect(screen.queryByText('Certificados ESPM')).toBeNull();
});

it('rotas válidas não viram "não encontrada" (a / segue sendo o início)', () => {
  montar('/');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Certificados ESPM');
  expect(within(screen.getByRole('list')).getAllByRole('region')).toHaveLength(5);
});

// T08-17: a página pública e o embed não tocam na carteira (0 request, 0 ouvinte).
describe('carteira por rota', () => {
  let carteira: ReturnType<typeof instalarCarteira>;
  beforeEach(() => {
    carteira = instalarCarteira({ eth_accounts: [], eth_chainId: '0xaa36a7' });
    gravar({ conexao: { conta: CONTRATO as never, chainId: 11155111, saldoWei: 1n } });
  });
  afterEach(removerCarteira);

  // /C/… (maiúscula) também abre a página pública: o Router não diferencia caixa
  it.each([`/c/${CONTRATO}/0`, `/c/${CONTRATO}/0?embed=1`, `/C/${CONTRATO}/0`])('%s: 0 request e 0 ouvinte', async (rota) => {
    montar(rota);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(carteira.request).not.toHaveBeenCalled();
    expect(carteira.ouvintes).toEqual({});
  });

  it('controle: /publicar consulta eth_accounts e eth_chainId e escuta a carteira', async () => {
    montar('/publicar');
    await waitFor(() => expect(carteira.request.mock.calls.map(([a]) => a.method).sort()).toEqual(['eth_accounts', 'eth_chainId']));
    expect(Object.keys(carteira.ouvintes).sort()).toEqual(['accountsChanged', 'chainChanged']);
  });
});
