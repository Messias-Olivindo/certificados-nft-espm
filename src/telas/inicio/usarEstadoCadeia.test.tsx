import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Endereco } from '../../contracts/tipos';
import { gravar, lerSessao, limparSessao } from '../../sessao/armazenamento';
import type { PropsTela } from '../cadeia/props';
import { usarEstadoCadeia } from './usarEstadoCadeia';

const A = '0xAAAA000000000000000000000000000000000001' as Endereco;
const C = '0x7a3F000000000000000000000000000000009c21' as Endereco;
let props: PropsTela;
function Pega() { props = usarEstadoCadeia(); return null; }

beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(cleanup);

it('deriva o EstadoAssistente da Sessao, com a mesma referência enquanto nada muda', () => {
  gravar({ contrato: C, arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } });
  const { rerender } = render(<Pega />);
  expect(props.estado).toEqual({ conexao: undefined, cidArte: 'a', cidJson: 'j', contrato: C, resultados: [] });
  const antes = props.estado;
  rerender(<Pega />);
  expect(props.estado).toBe(antes);
});

it('atualizar traduz conexao/contrato/resultados para a Sessao e ignora form', () => {
  render(<Pega />);
  props.atualizar({ contrato: C, resultados: [{ membro: A, status: 'emitido', tokenId: 3n }], form: { nome: 'x', descricao: '', emissor: '', data: '', identificador: '' } });
  expect(lerSessao().contrato).toBe(C);
  expect(lerSessao().resultados[0].tokenId).toBe(3n);
  expect(JSON.stringify(Object.keys(lerSessao()).sort())).not.toContain('form');
  props.atualizar({ contrato: undefined });
  expect(lerSessao().contrato).toBeUndefined();
  expect(lerSessao().resultados).toHaveLength(1);
});

it('cidArte/cidJson viram arte colada e NÃO conferida, fundindo com o que já existe', () => {
  gravar({ arte: { cidArte: 'velha', cidJson: 'j0', origem: 'gerada', conferida: false } });
  render(<Pega />);
  props.atualizar({ cidJson: 'j1' });
  expect(lerSessao().arte).toEqual({ cidArte: 'velha', cidJson: 'j1', origem: 'colada', conferida: false });
});

it('B1: atualizar({cidArte, cidJson}) nunca deixa conferida=true, nem sobre uma arte já conferida', () => {
  gravar({ arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true } });
  render(<Pega />);
  props.atualizar({ cidArte: 'b', cidJson: 'k' });
  expect(lerSessao().arte?.conferida).toBe(false);
});

it('atualizar tem identidade estável', () => {
  const { rerender } = render(<Pega />);
  const a = props.atualizar;
  gravar({ contrato: C });
  rerender(<Pega />);
  expect(props.atualizar).toBe(a);
});
