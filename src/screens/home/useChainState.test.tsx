import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Address } from '../../contracts/types';
import { save, readSession, clearSession } from '../../session/storage';
import type { ScreenProps } from '../chain/props';
import { useChainState } from './useChainState';

const A = '0xAAAA000000000000000000000000000000000001' as Address;
const C = '0x7a3F000000000000000000000000000000009c21' as Address;
let props: ScreenProps;
// eslint-disable-next-line react-hooks/globals -- coletor do teste: o nome use* agora liga a regra, que antes não via o hook
function Pega() { props = useChainState(); return null; }

beforeEach(() => { localStorage.clear(); clearSession(); });
afterEach(cleanup);

it('deriva o EstadoAssistente da Sessao, com a mesma referência enquanto nada muda', () => {
  save({ contrato: C, arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } });
  const { rerender } = render(<Pega />);
  expect(props.state).toEqual({ conexao: undefined, cidArte: 'a', cidJson: 'j', contrato: C, resultados: [] });
  const antes = props.state;
  rerender(<Pega />);
  expect(props.state).toBe(antes);
});

it('atualizar traduz conexao/contrato/resultados para a Sessao e ignora form', () => {
  render(<Pega />);
  props.update({ contrato: C, resultados: [{ membro: A, status: 'emitido', tokenId: 3n }], form: { nome: 'x', descricao: '', emissor: '', data: '', identificador: '' } });
  expect(readSession().contrato).toBe(C);
  expect(readSession().resultados[0].tokenId).toBe(3n);
  expect(JSON.stringify(Object.keys(readSession()).sort())).not.toContain('form');
  props.update({ contrato: undefined });
  expect(readSession().contrato).toBeUndefined();
  expect(readSession().resultados).toHaveLength(1);
});

it('cidArte/cidJson viram arte colada e NÃO conferida, fundindo com o que já existe', () => {
  save({ arte: { cidArte: 'velha', cidJson: 'j0', origem: 'gerada', conferida: false } });
  render(<Pega />);
  props.update({ cidJson: 'j1' });
  expect(readSession().arte).toEqual({ cidArte: 'velha', cidJson: 'j1', origem: 'colada', conferida: false });
});

it('B1: atualizar({cidArte, cidJson}) nunca deixa conferida=true, nem sobre uma arte já conferida', () => {
  save({ arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } });
  render(<Pega />);
  props.update({ cidArte: 'b', cidJson: 'k' });
  expect(readSession().arte?.conferida).toBe(false);
});

it('atualizar tem identidade estável', () => {
  const { rerender } = render(<Pega />);
  const a = props.update;
  save({ contrato: C });
  rerender(<Pega />);
  expect(props.update).toBe(a);
});
