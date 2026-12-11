import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { limparSessao } from '../../sessao/armazenamento';

vi.mock('../../cadeia', async () => ({ cadeia: (await import('../../contracts/mock')).cadeiaMock }));

beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(cleanup);

it('(m) a rota /criar mostra o módulo de verdade (não o stub)', () => {
  render(<MemoryRouter initialEntries={['/criar']}><App /></MemoryRouter>);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Criar o certificado');
  expect(screen.getByRole('button', { name: 'Gerar e enviar ao IPFS' })).toBeTruthy();
  expect(screen.getByAltText('Prévia do certificado')).toBeTruthy();
  expect(screen.queryByText('Esta parte chega em breve.')).toBeNull();
});
