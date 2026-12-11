import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { limparSessao } from './sessao/armazenamento';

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

it('rota desconhecida cai no início', () => {
  montar('/xyz');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Certificados ESPM');
  expect(screen.getAllByRole('region')).toHaveLength(5);
});
