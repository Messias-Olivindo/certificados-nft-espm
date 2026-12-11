import { beforeEach, expect, it, vi } from 'vitest';
import type { Endereco } from '../../contracts/tipos';
import { CHAVE_SESSAO, gravar, limparSessao } from '../../sessao/armazenamento';

vi.mock('../../cadeia', () => ({ cadeia: {} }));
import './index'; // o gancho vem pelo index do módulo, que o App carrega na abertura
import { CHAVES_RASTROS } from './rastros';
import { guardarEnvio } from './envio';

const C = ('0x' + '1'.repeat(40)) as Endereco;
const A = ('0x' + 'a'.repeat(40)) as Endereco;
const OUTRA = 'espm.outra-coisa';

beforeEach(() => { localStorage.clear(); limparSessao(); });

function encher() {
  gravar({ contrato: C });
  guardarEnvio(C, [{ membro: A, status: 'pendente' }]);
  localStorage.setItem('espm.equipe', 'EQ-01');
  localStorage.setItem('espm.assistente.v1', '{"cidJson":"x"}');
  localStorage.setItem(OUTRA, 'fica');
}
const presentes = () => CHAVES_RASTROS.filter((k) => localStorage.getItem(k) !== null);

it('a lista cobre as 3 chaves: envio, equipe e assistente antigo', () => {
  expect([...CHAVES_RASTROS]).toEqual(['espm.envio', 'espm.equipe', 'espm.assistente.v1']);
});

it('"Limpar a sessão" (limparSessao) apaga envio, equipe e assistente antigo, e só eles', () => {
  encher();
  expect(presentes()).toHaveLength(3);
  limparSessao();
  expect(presentes()).toEqual([]);
  expect(localStorage.getItem(OUTRA)).toBe('fica');
});

it('trocar de carteira (gravar sem remover a chave da sessão) NÃO apaga o registro do envio', () => {
  encher();
  gravar({ conexao: undefined, contrato: undefined, resultados: [] });
  expect(localStorage.getItem(CHAVE_SESSAO)).not.toBeNull();
  expect(presentes()).toHaveLength(3);
});

it('sessão vazia (chave presente, sem nada dentro) também não apaga: não é "limpar"', () => {
  encher();
  gravar({ conexao: undefined, contrato: undefined, arte: undefined, campos: undefined, resultados: [] });
  expect(presentes()).toHaveLength(3);
});

it('sem a chave da sessão desde o início, limparSessao não apaga nada', () => {
  localStorage.setItem('espm.envio', '{"contrato":"x","resultados":[]}');
  localStorage.setItem('espm.equipe', 'EQ-01');
  limparSessao(); // a chave já não existia
  expect(presentes()).toEqual(['espm.envio', 'espm.equipe']);
});

it('limpar duas vezes seguidas: o que for gravado depois da 1ª limpeza não some na 2ª', () => {
  encher();
  limparSessao();
  localStorage.setItem('espm.equipe', 'EQ-02');
  limparSessao();
  expect(localStorage.getItem('espm.equipe')).toBe('EQ-02');
});

it('outra aba que limpa a sessão (evento storage) também limpa os rastros', () => {
  encher();
  localStorage.removeItem(CHAVE_SESSAO); // feito pela outra aba
  window.dispatchEvent(new StorageEvent('storage', { key: CHAVE_SESSAO, oldValue: '{}', newValue: null }));
  expect(presentes()).toEqual([]);
});
