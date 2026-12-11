import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sessao } from '../contracts/sessao';
import { assinar, CHAVE_SESSAO, desserializar, gravar, gravarContrato, lerSessao, limparSessao, serializar } from './armazenamento';

const A = '0xAAAA000000000000000000000000000000000001';
const B = '0xBBBB000000000000000000000000000000000002';
const HASH = `0x${'ab'.repeat(32)}` as const;
const CAMPO = { id: 'c1', rotulo: 'Título', valor: 'X', naImagem: true, x: 50, y: 40.5, tamanho: 'M', cor: 'escura' } as const;
const CHEIA: Sessao = {
  conexao: { conta: A, chainId: 11155111, saldoWei: 5n },
  arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true },
  campos: [CAMPO],
  contrato: B,
  resultados: [
    { membro: A, status: 'emitido', tokenId: 7n, txHash: HASH },
    { membro: B, status: 'falhou', erro: 'recusado' },
  ],
};

beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(() => { vi.restoreAllMocks(); limparSessao(); });

it('bigint vai como texto e volta como bigint', () => {
  const texto = serializar(CHEIA);
  expect(texto).toContain('"saldoWei":"5"');
  const s = desserializar(texto);
  expect(typeof s.conexao?.saldoWei).toBe('bigint');
  expect(s.conexao?.saldoWei).toBe(5n);
  expect(typeof s.resultados[0].tokenId).toBe('bigint');
  expect(s.resultados[0].tokenId).toBe(7n);
  expect(s).toEqual(CHEIA);
});

it('serializar não lança com bigint', () => {
  expect(() => serializar({ resultados: [], conexao: { conta: A, chainId: 1, saldoWei: 2n ** 80n } })).not.toThrow();
});

it.each([
  ['JSON inválido', '{nao e json'],
  ['null', 'null'],
  ['lista', '[]'],
  ['formato antigo', '{"cidArte":"x","form":{}}'],
  ['sem resultados', '{"contrato":"' + A + '"}'],
  ['saldoWei não numérico', JSON.stringify({ resultados: [], conexao: { conta: A, chainId: 1, saldoWei: 'abc' } })],
  ['saldoWei número', JSON.stringify({ resultados: [], conexao: { conta: A, chainId: 1, saldoWei: 5 } })],
  ['chainId fracionário', JSON.stringify({ resultados: [], conexao: { conta: A, chainId: 1.5, saldoWei: '5' } })],
  ['conta curta', JSON.stringify({ resultados: [], conexao: { conta: '0x12', chainId: 1, saldoWei: '5' } })],
  ['contrato inválido', JSON.stringify({ resultados: [], contrato: 'oi' })],
  ['status desconhecido', JSON.stringify({ resultados: [{ membro: A, status: 'ok' }] })],
  ['tokenId não numérico', JSON.stringify({ resultados: [{ membro: A, status: 'emitido', tokenId: 'x' }] })],
  ['origem desconhecida', JSON.stringify({ resultados: [], arte: { cidArte: 'a', cidJson: 'j', origem: 'outra', conferida: true } })],
  ['campo com tipo errado', JSON.stringify({ resultados: [], campos: [{ ...CAMPO, x: '50' }] })],
  ['tamanho desconhecido', JSON.stringify({ resultados: [], campos: [{ ...CAMPO, tamanho: 'GG' }] })],
])('%s = sessão vazia, sem lançar', (_n, raw) => {
  expect(() => desserializar(raw)).not.toThrow();
  expect(desserializar(raw)).toEqual({ resultados: [] });
});

it('null (nada guardado) = sessão vazia, sempre a mesma constante', () => {
  expect(desserializar(null)).toBe(desserializar('{"x":1}'));
});

it('duas leituras sem escrita devolvem a mesma referência; escrever troca', () => {
  gravar({ contrato: B });
  const a = lerSessao();
  expect(lerSessao()).toBe(a);
  gravar({ contrato: A });
  expect(lerSessao()).not.toBe(a);
  expect(lerSessao().contrato).toBe(A);
});

it('relê o localStorage (teste ou outra aba mexeu na chave)', () => {
  gravar({ contrato: B });
  localStorage.clear();
  expect(lerSessao()).toEqual({ resultados: [] });
  localStorage.setItem(CHAVE_SESSAO, serializar({ resultados: [], contrato: A }));
  expect(lerSessao().contrato).toBe(A);
});

it('chave undefined apaga o campo; o resto fica', () => {
  gravar(CHEIA);
  gravar({ conexao: undefined, resultados: [] });
  const s = lerSessao();
  expect(s.conexao).toBeUndefined();
  expect(s.resultados).toEqual([]);
  expect(s.arte?.cidJson).toBe('j');
  expect('conexao' in JSON.parse(localStorage.getItem(CHAVE_SESSAO)!)).toBe(false);
});

it('setItem que lança: gravar não lança e a leitura devolve o novo valor (só em memória)', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('cheio', 'QuotaExceededError'); });
  expect(() => gravar({ contrato: B })).not.toThrow();
  const s = lerSessao();
  expect(s.contrato).toBe(B);
  expect(lerSessao()).toBe(s);
  gravar({ arte: CHEIA.arte });
  expect(lerSessao().contrato).toBe(B); // acumula em memória
  expect(lerSessao().arte?.cidArte).toBe('a');
});

it('gravarContrato: contrato novo zera os resultados; o mesmo endereço (outra caixa) os mantém', () => {
  gravar(CHEIA);
  gravarContrato(B.toLowerCase() as typeof B);
  expect(lerSessao().resultados).toHaveLength(2);
  gravarContrato(A);
  expect(lerSessao().contrato).toBe(A);
  expect(lerSessao().resultados).toEqual([]);
});

it('limparSessao apaga a chave e avisa os assinantes; assinar/cancelar', () => {
  gravar(CHEIA);
  const cb = vi.fn();
  const cancelar = assinar(cb);
  limparSessao();
  expect(localStorage.getItem(CHAVE_SESSAO)).toBeNull();
  expect(lerSessao()).toEqual({ resultados: [] });
  expect(cb).toHaveBeenCalledTimes(1);
  gravar({ contrato: A });
  expect(cb).toHaveBeenCalledTimes(2);
  cancelar();
  gravar({ contrato: B });
  expect(cb).toHaveBeenCalledTimes(2);
});

it('evento storage de outra aba avisa os assinantes (só da nossa chave)', () => {
  const cb = vi.fn();
  const cancelar = assinar(cb);
  window.dispatchEvent(new StorageEvent('storage', { key: 'outra' }));
  expect(cb).not.toHaveBeenCalled();
  window.dispatchEvent(new StorageEvent('storage', { key: CHAVE_SESSAO }));
  expect(cb).toHaveBeenCalledTimes(1);
  cancelar();
  window.dispatchEvent(new StorageEvent('storage', { key: CHAVE_SESSAO }));
  expect(cb).toHaveBeenCalledTimes(1);
});
