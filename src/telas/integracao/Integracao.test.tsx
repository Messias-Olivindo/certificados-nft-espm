import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { Integracao } from './Integracao';

afterEach(cleanup);
const C = '0x7a3F000000000000000000000000000000009c21';
const monta = (url: string) => render(<MemoryRouter initialEntries={[url]}><Integracao /></MemoryRouter>);

it('query válida preenche e habilita Copiar nas duas versões', () => {
  monta(`/integracao?contrato=${C}&cid=bafyX`);
  expect(screen.getAllByRole('button', { name: 'Copiar' })).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: 'Copiar' }).every((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
  expect(screen.getAllByText(/ipfs:\/\/bafyX/).length).toBeGreaterThan(0);
});

it('endereço inválido: mensagem e botões desabilitados', () => {
  monta('/integracao?contrato=0x123');
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Copiar' }).every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
});

it('sem contrato: campo vazio com ajuda, sem alerta', () => {
  monta('/integracao');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(/Você encontra esse endereço/)).toBeTruthy();
});
