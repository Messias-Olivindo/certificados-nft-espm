import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Assistente } from './Assistente';

vi.mock('../../cadeia', async () => ({ cadeia: (await import('../../contracts/mock')).cadeiaMock }));

afterEach(() => { cleanup(); localStorage.clear(); });

it('aviso da frase de recuperação sempre visível', () => {
  render(<Assistente />);
  expect(screen.getByRole('note').textContent).toContain('nunca pede sua frase de recuperação');
});

it('"Já tenho contrato" sem CIDs conferidos não chega à emissão', async () => {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/Continuar com o contrato/);
  fireEvent.click(screen.getByText(/Continuar com o contrato/));
  expect(screen.getByText(/Antes de emitir, confira os CIDs/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Emitir' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
});
