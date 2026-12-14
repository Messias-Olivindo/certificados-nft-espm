import { expect, it } from 'vitest';
import type { Session } from '../../contracts/session';
import { nextStep, states } from './states';

const A = '0xAAAA000000000000000000000000000000000001';
const CONTRACT = '0x7a3F000000000000000000000000000000009c21' as const;
const CONNECTION = { conta: A, chainId: 11155111, saldoWei: 1n } as const;
const ARTWORK = { cidArte: 'bafyARTE', cidJson: 'bafyJSON', origem: 'gerada', conferida: true } as const;

const of = (s: Partial<Session> = {}) => states({ resultados: [], ...s });
const pending = (s: Partial<Session> = {}) => Object.fromEntries(Object.entries(of(s)).map(([k, v]) => [k, v.falta]));

// A tela não mostra mais "Falta: …", mas a regra do que falta decide o passo da vez e o ✓ da casca: estas são as asserções que ficaram do Home.test.
it('sessão vazia: tudo falta, com o que falta', () => {
  expect(pending()).toEqual({
    criar: ['criar a arte e as informações'],
    publicar: ['conectar a carteira', 'publicar o contrato'],
    emitir: ['conectar a carteira', 'publicar o contrato', 'conferir a arte'],
    prova: ['publicar o contrato', 'emitir os certificados'],
    integracao: ['o endereço do contrato'],
  });
  expect(nextStep(of())).toBe('criar');
});

it('só conectada: Publicar pede só o contrato', () => {
  expect(of({ conexao: CONNECTION }).publicar.falta).toEqual(['publicar o contrato']);
});

it('com arte: Criar feito; Emitir ainda pede carteira e contrato, não a arte', () => {
  const e = of({ arte: ARTWORK });
  expect(e.criar.falta).toEqual([]);
  expect(e.criar.detalhe).toBe('arte colada'); // sem campos na Sessão (F7v1 P1-3)
  expect(e.emitir.falta).toEqual(['conectar a carteira', 'publicar o contrato']);
  expect(nextStep(e)).toBe('publicar');
});

it('arte ainda não conferida (gerada): Emitir pede conferir a arte', () => {
  expect(of({ conexao: CONNECTION, contrato: CONTRACT, arte: { ...ARTWORK, conferida: false } }).emitir.falta).toEqual(['conferir a arte']);
});

it('com contrato: Publicar e Site prontos; Prova ainda falta emitir', () => {
  const e = of({ contrato: CONTRACT });
  expect(e.publicar.falta).toEqual([]);
  expect(e.publicar.detalhe).toBe('contrato 0x7a3F…9c21');
  expect(e.integracao.falta).toEqual([]);
  expect(e.prova.falta).toEqual(['emitir os certificados']);
});

it('tudo pronto menos a emissão: Emitir diz "emitir os certificados" e é o passo da vez', () => {
  const e = of({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK });
  expect(e.emitir.falta).toEqual(['emitir os certificados']);
  expect(nextStep(e)).toBe('emitir');
});

it('com resultado emitido: Entregar e Prova prontos; só "falhou" não conta; tudo pronto volta ao primeiro passo', () => {
  const base = { conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK };
  const ok = of({ ...base, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }, { membro: A, status: 'emitido', tokenId: 1n }, { membro: A, status: 'falhou' }] });
  expect(ok.emitir.falta).toEqual([]);
  expect(ok.emitir.detalhe).toBe('2 emitidos');
  expect(ok.prova.falta).toEqual([]);
  expect(nextStep(ok)).toBe('criar'); // tudo pronto: o primeiro
  const failed = of({ ...base, resultados: [{ membro: A, status: 'falhou' }] });
  expect(failed.emitir.falta).toEqual(['emitir os certificados']);
  expect(failed.prova.falta).toEqual(['emitir os certificados']);
});

it('rota da integração: sem contrato, com contrato, com contrato e cidJson', () => {
  expect(of().integracao.rota).toBe('/integracao');
  expect(of({ contrato: CONTRACT }).integracao.rota).toBe(`/integracao?contrato=${CONTRACT}`);
  expect(of({ contrato: CONTRACT, arte: ARTWORK }).integracao.rota).toBe(`/integracao?contrato=${CONTRACT}&cid=bafyJSON`);
});
