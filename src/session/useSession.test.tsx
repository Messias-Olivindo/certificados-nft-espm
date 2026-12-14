import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Address } from '../contracts/types';
import { clearSession } from './storage';
import { useSession } from './useSession';

const A = '0xAAAA000000000000000000000000000000000001' as Address;
const setters: unknown[] = [];

function See({ id }: { id: string }) {
  const [s, save] = useSession();
  setters.push(save);
  return <p data-testid={id}>{s.contrato ?? 'sem'}<button onClick={() => save({ contrato: A })}>{id}</button></p>;
}

beforeEach(() => { localStorage.clear(); clearSession(); setters.length = 0; });
afterEach(cleanup);

it('vários componentes enxergam a mesma sessão e a função de atualizar tem identidade estável', () => {
  render(<><See id="a" /><See id="b" /></>);
  expect(screen.getByTestId('b').textContent).toContain('sem');
  act(() => screen.getByText('a').click());
  expect(screen.getByTestId('a').textContent).toContain(A);
  expect(screen.getByTestId('b').textContent).toContain(A);
  expect(new Set(setters).size).toBe(1);
});

it('reage a mudança de outra aba', () => {
  render(<See id="a" />);
  act(() => {
    localStorage.setItem('espm.sessao.v1', JSON.stringify({ resultados: [], contrato: A }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'espm.sessao.v1' }));
  });
  expect(screen.getByTestId('a').textContent).toContain(A);
});
