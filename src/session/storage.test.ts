import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Session } from '../contracts/session';
import { sign, KEY_SESSION, deserialize, save, saveContract, readSession, clearSession, serialize } from './storage';

const A = '0xAAAA000000000000000000000000000000000001';
const B = '0xBBBB000000000000000000000000000000000002';
const HASH = `0x${'ab'.repeat(32)}` as const;
const FIELD = { id: 'c1', rotulo: 'Título', valor: 'X', naImagem: true, x: 50, y: 40.5, tamanho: 'M', cor: 'escura' } as const;
const FULL: Session = {
  conexao: { conta: A, chainId: 11155111, saldoWei: 5n },
  arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true },
  campos: [FIELD],
  contrato: B,
  resultados: [
    { membro: A, status: 'emitido', tokenId: 7n, txHash: HASH },
    { membro: B, status: 'falhou', erro: 'recusado' },
  ],
};

beforeEach(() => { localStorage.clear(); clearSession(); });
afterEach(() => { vi.restoreAllMocks(); clearSession(); });

it('bigint vai como texto e volta como bigint', () => {
  const text = serialize(FULL);
  expect(text).toContain('"saldoWei":"5"');
  const s = deserialize(text);
  expect(typeof s.conexao?.saldoWei).toBe('bigint');
  expect(s.conexao?.saldoWei).toBe(5n);
  expect(typeof s.resultados[0].tokenId).toBe('bigint');
  expect(s.resultados[0].tokenId).toBe(7n);
  expect(s).toEqual(FULL);
});

it('serializar não lança com bigint', () => {
  expect(() => serialize({ resultados: [], conexao: { conta: A, chainId: 1, saldoWei: 2n ** 80n } })).not.toThrow();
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
  ['campo com tipo errado', JSON.stringify({ resultados: [], campos: [{ ...FIELD, x: '50' }] })],
  ['tamanho desconhecido', JSON.stringify({ resultados: [], campos: [{ ...FIELD, tamanho: 'GG' }] })],
])('%s = sessão vazia, sem lançar', (_n, raw) => {
  expect(() => deserialize(raw)).not.toThrow();
  expect(deserialize(raw)).toEqual({ resultados: [] });
});

it('null (nada guardado) = sessão vazia, sempre a mesma constante', () => {
  expect(deserialize(null)).toBe(deserialize('{"x":1}'));
});

it('duas leituras sem escrita devolvem a mesma referência; escrever troca', () => {
  save({ contrato: B });
  const a = readSession();
  expect(readSession()).toBe(a);
  save({ contrato: A });
  expect(readSession()).not.toBe(a);
  expect(readSession().contrato).toBe(A);
});

it('relê o localStorage (teste ou outra aba mexeu na chave)', () => {
  save({ contrato: B });
  localStorage.clear();
  expect(readSession()).toEqual({ resultados: [] });
  localStorage.setItem(KEY_SESSION, serialize({ resultados: [], contrato: A }));
  expect(readSession().contrato).toBe(A);
});

it('chave undefined apaga o campo; o resto fica', () => {
  save(FULL);
  save({ conexao: undefined, resultados: [] });
  const s = readSession();
  expect(s.conexao).toBeUndefined();
  expect(s.resultados).toEqual([]);
  expect(s.arte?.cidJson).toBe('j');
  expect('conexao' in JSON.parse(localStorage.getItem(KEY_SESSION)!)).toBe(false);
});

it('setItem que lança: gravar não lança e a leitura devolve o novo valor (só em memória)', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('cheio', 'QuotaExceededError'); });
  expect(() => save({ contrato: B })).not.toThrow();
  const s = readSession();
  expect(s.contrato).toBe(B);
  expect(readSession()).toBe(s);
  save({ arte: FULL.arte });
  expect(readSession().contrato).toBe(B); // acumula em memória
  expect(readSession().arte?.cidArte).toBe('a');
});

it('gravarContrato: contrato novo zera os resultados; o mesmo endereço (outra caixa) os mantém', () => {
  save(FULL);
  saveContract(B.toLowerCase() as typeof B);
  expect(readSession().resultados).toHaveLength(2);
  saveContract(A);
  expect(readSession().contrato).toBe(A);
  expect(readSession().resultados).toEqual([]);
});

it('limparSessao apaga a chave e avisa os assinantes; assinar/cancelar', () => {
  save(FULL);
  const cb = vi.fn();
  const cancel = sign(cb);
  clearSession();
  expect(localStorage.getItem(KEY_SESSION)).toBeNull();
  expect(readSession()).toEqual({ resultados: [] });
  expect(cb).toHaveBeenCalledTimes(1);
  save({ contrato: A });
  expect(cb).toHaveBeenCalledTimes(2);
  cancel();
  save({ contrato: B });
  expect(cb).toHaveBeenCalledTimes(2);
});

it('evento storage de outra aba avisa os assinantes (só da nossa chave)', () => {
  const cb = vi.fn();
  const cancel = sign(cb);
  window.dispatchEvent(new StorageEvent('storage', { key: 'outra' }));
  expect(cb).not.toHaveBeenCalled();
  window.dispatchEvent(new StorageEvent('storage', { key: KEY_SESSION }));
  expect(cb).toHaveBeenCalledTimes(1);
  cancel();
  window.dispatchEvent(new StorageEvent('storage', { key: KEY_SESSION }));
  expect(cb).toHaveBeenCalledTimes(1);
});

// V2-PR1 (nomes em inglês): o JSON abaixo foi escrito à mão no formato que a v0.2.0 já grava no navegador de quem usa.
// A versão com o código renomeado tem de ler esse texto igual e regravá-lo com os mesmos campos (nenhum nome de campo mudou).
it('lê um JSON escrito à mão no formato da v0.2.0 e o regrava com os mesmos campos', () => {
  const written =
    '{"conexao":{"conta":"0xAAAA000000000000000000000000000000000001","chainId":11155111,"saldoWei":"5"},' +
    '"arte":{"cidArte":"bafyArte","cidJson":"bafyJson","origem":"colada","conferida":true},' +
    '"campos":[{"id":"c1","rotulo":"Título","valor":"X","naImagem":true,"x":50,"y":40.5,"tamanho":"M","cor":"escura"}],' +
    '"contrato":"0xBBBB000000000000000000000000000000000002",' +
    '"resultados":[{"membro":"0xAAAA000000000000000000000000000000000001","status":"emitido","tokenId":"7","txHash":"0x' + 'ab'.repeat(32) + '"},' +
    '{"membro":"0xBBBB000000000000000000000000000000000002","status":"falhou","erro":"recusado"}]}';
  localStorage.setItem(KEY_SESSION, written);
  expect(KEY_SESSION).toBe('espm.sessao.v1');
  expect(readSession()).toEqual({
    conexao: { conta: A, chainId: 11155111, saldoWei: 5n },
    arte: { cidArte: 'bafyArte', cidJson: 'bafyJson', origem: 'colada', conferida: true },
    campos: [FIELD],
    contrato: B,
    resultados: [
      { membro: A, status: 'emitido', tokenId: 7n, txHash: HASH },
      { membro: B, status: 'falhou', erro: 'recusado' },
    ],
  });
  expect(JSON.parse(serialize(deserialize(written)))).toEqual(JSON.parse(written)); // mesmos campos e valores (a ordem das chaves é a do código)
});
