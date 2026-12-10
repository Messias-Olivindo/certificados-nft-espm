import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Assistente } from './Assistente';
import { TelaMetadado } from './TelaMetadado';

const { cadeia } = vi.hoisted(() => ({ cadeia: { checarContrato: vi.fn(async () => ({ ok: true })) } }));
vi.mock('../../cadeia', () => ({ cadeia }));

beforeEach(() => { localStorage.clear(); cadeia.checarContrato.mockClear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('"Checar contrato" sem carteira conectada avisa e não chama checarContrato', () => {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Já tenho contrato'));
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: '0x7a3F000000000000000000000000000000009c21' } });
  fireEvent.click(screen.getByText('Checar contrato'));
  expect(screen.getByText('Conecte a carteira primeiro.')).toBeTruthy();
  expect(cadeia.checarContrato).not.toHaveBeenCalled();
});

it('endereço vazio mostra "Cole o endereço do contrato."', () => {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Já tenho contrato'));
  expect(screen.getByText('Cole o endereço do contrato.')).toBeTruthy();
});

it('baixar certificado.json só revoga a URL depois do clique', () => {
  vi.useFakeTimers();
  const revogar = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = revogar;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const form = { nome: 'N', descricao: 'D', emissor: 'E', data: '2026-12-07', identificador: 'EQ-01' };
  render(<TelaMetadado estado={{ resultados: [], form, cidArte: 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG' }} atualizar={vi.fn()} onLiberado={vi.fn()} />);
  fireEvent.click(screen.getByText('Baixar certificado.json'));
  expect(revogar).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(revogar).toHaveBeenCalledWith('blob:x');
});
