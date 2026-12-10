import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { App } from './App';
import { cadeia } from './cadeia';
import { cadeiaMock } from './contracts/mock';

afterEach(cleanup);

it.each([
  ['/', 'Assistente'],
  ['/integracao', 'Integração'],
  ['/c/0x7a3F000000000000000000000000000000009c21/1', 'Página pública'],
])('rota %s renderiza %s', (rota, nome) => {
  render(<MemoryRouter initialEntries={[rota]}><App /></MemoryRouter>);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(nome);
});

it('assistente liga as 3 telas de cadeia', () => {
  render(<MemoryRouter initialEntries={['/']}><App /></MemoryRouter>);
  expect(screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Publicar', 'Emitir', 'Prova']);
});

it('cadeia é o mock no T-00', () => {
  expect(cadeia).toBe(cadeiaMock);
});
