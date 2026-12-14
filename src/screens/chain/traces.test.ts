import { beforeEach, expect, it, vi } from 'vitest';
import type { Address } from '../../contracts/types';
import { KEY_SESSION, save, clearSession } from '../../session/storage';

vi.mock('../../chain', () => ({ chain: {} }));
import './index'; // o gancho vem pelo index do módulo, que o App carrega na abertura
import { KEYS_TRACES } from './traces';
import { saveSubmission } from './submission';

const C = ('0x' + '1'.repeat(40)) as Address;
const A = ('0x' + 'a'.repeat(40)) as Address;
const OTHER = 'espm.outra-coisa';

beforeEach(() => { localStorage.clear(); clearSession(); });

function fill() {
  save({ contrato: C });
  saveSubmission(C, [{ membro: A, status: 'pendente' }]);
  localStorage.setItem('espm.equipe', 'EQ-01');
  localStorage.setItem('espm.assistente.v1', '{"cidJson":"x"}');
  localStorage.setItem(OTHER, 'fica');
}
const present = () => KEYS_TRACES.filter((k) => localStorage.getItem(k) !== null);

it('a lista cobre as 3 chaves: envio, equipe e assistente antigo', () => {
  expect([...KEYS_TRACES]).toEqual(['espm.envio', 'espm.equipe', 'espm.assistente.v1']);
});

it('"Limpar a sessão" (limparSessao) apaga envio, equipe e assistente antigo, e só eles', () => {
  fill();
  expect(present()).toHaveLength(3);
  clearSession();
  expect(present()).toEqual([]);
  expect(localStorage.getItem(OTHER)).toBe('fica');
});

it('trocar de carteira (gravar sem remover a chave da sessão) NÃO apaga o registro do envio', () => {
  fill();
  save({ conexao: undefined, contrato: undefined, resultados: [] });
  expect(localStorage.getItem(KEY_SESSION)).not.toBeNull();
  expect(present()).toHaveLength(3);
});

it('sessão vazia (chave presente, sem nada dentro) também não apaga: não é "limpar"', () => {
  fill();
  save({ conexao: undefined, contrato: undefined, arte: undefined, campos: undefined, resultados: [] });
  expect(present()).toHaveLength(3);
});

it('sem a chave da sessão desde o início, limparSessao não apaga nada', () => {
  localStorage.setItem('espm.envio', '{"contrato":"x","resultados":[]}');
  localStorage.setItem('espm.equipe', 'EQ-01');
  clearSession(); // a chave já não existia
  expect(present()).toEqual(['espm.envio', 'espm.equipe']);
});

it('limpar duas vezes seguidas: o que for gravado depois da 1ª limpeza não some na 2ª', () => {
  fill();
  clearSession();
  localStorage.setItem('espm.equipe', 'EQ-02');
  clearSession();
  expect(localStorage.getItem('espm.equipe')).toBe('EQ-02');
});

it('outra aba que limpa a sessão (evento storage) também limpa os rastros', () => {
  fill();
  localStorage.removeItem(KEY_SESSION); // feito pela outra aba
  window.dispatchEvent(new StorageEvent('storage', { key: KEY_SESSION, oldValue: '{}', newValue: null }));
  expect(present()).toEqual([]);
});
