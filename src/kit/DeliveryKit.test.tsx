import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Address, Kit } from '../contracts/types';
import { DeliveryKit } from './DeliveryKit';
import { formatKit } from './formatKit';

const C = ('0x' + '1'.repeat(40)) as Address;
const kit: Kit = {
  equipe: 'EQ-01', contrato: C, dono: C, linkExplorador: 'https://x/address/' + C, cidArte: 'bafyA', cidJson: 'bafyJ',
  tokens: [{ id: 0n, dono: C, locked: true }], trava: 'recusado (Intransferivel)', paginasPublicas: [`https://s/c/${C}/0`],
};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('T-10 item 3: a caixa de texto do kit tem nome acessível e o texto do kit não mudou', () => {
  render(<DeliveryKit kit={kit} />);
  const checkbox = screen.getByRole('textbox', { name: /kit de entrega/i }) as HTMLTextAreaElement;
  expect(checkbox.value).toBe(formatKit(kit));
});

it('T-10 item 7: o botão principal é "Copiar o kit de entrega" (um só) e copia o texto do kit', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const { container } = render(<DeliveryKit kit={kit} />);
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
  const b = screen.getByRole('button', { name: 'Copiar o kit de entrega' });
  expect(b.className).toContain('botao-principal');
  fireEvent.click(b);
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('copiado'));
  expect(writeText).toHaveBeenCalledWith(formatKit(kit));
});
