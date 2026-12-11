import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Endereco } from '../contracts/tipos';
import { limparSessao } from './armazenamento';
import { usarSessao } from './usarSessao';

const A = '0xAAAA000000000000000000000000000000000001' as Endereco;
const setters: unknown[] = [];

function Ver({ id }: { id: string }) {
  const [s, gravar] = usarSessao();
  setters.push(gravar);
  return <p data-testid={id}>{s.contrato ?? 'sem'}<button onClick={() => gravar({ contrato: A })}>{id}</button></p>;
}

beforeEach(() => { localStorage.clear(); limparSessao(); setters.length = 0; });
afterEach(cleanup);

it('vários componentes enxergam a mesma sessão e a função de atualizar tem identidade estável', () => {
  render(<><Ver id="a" /><Ver id="b" /></>);
  expect(screen.getByTestId('b').textContent).toContain('sem');
  act(() => screen.getByText('a').click());
  expect(screen.getByTestId('a').textContent).toContain(A);
  expect(screen.getByTestId('b').textContent).toContain(A);
  expect(new Set(setters).size).toBe(1);
});

it('reage a mudança de outra aba', () => {
  render(<Ver id="a" />);
  act(() => {
    localStorage.setItem('espm.sessao.v1', JSON.stringify({ resultados: [], contrato: A }));
    window.dispatchEvent(new StorageEvent('storage', { key: 'espm.sessao.v1' }));
  });
  expect(screen.getByTestId('a').textContent).toContain(A);
});
