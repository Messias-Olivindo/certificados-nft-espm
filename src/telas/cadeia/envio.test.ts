import { describe, expect, it } from 'vitest';
import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';
import { aplicarFalhas, ehRecusa, guardarEnvio, lerEnvio } from './envio';

const [A, B, C] = ['0x' + 'a'.repeat(40), '0x' + 'b'.repeat(40), '0x' + 'c'.repeat(40)] as Endereco[];
const ok = (membro: Endereco, id: bigint): ResultadoEmissao => ({ membro, status: 'emitido', tokenId: id, txHash: '0xdef' });

describe('aplicarFalhas', () => {
  it('(a) 2º falha, 3º emite: preserva [emitido, falhou, emitido]', () => {
    const rs = [ok(A, 0n), { membro: B, status: 'falhou' as const, erro: 'sem saldo' }, ok(C, 1n)];
    expect(aplicarFalhas(rs, [A, B, C]).map((r) => r.status)).toEqual(['emitido', 'falhou', 'emitido']);
  });
  it('(b) rejeição no 2º: o 2º (pendente) e o 3º (nunca reportado) viram falhou "não enviado"', () => {
    const rs: ResultadoEmissao[] = [ok(A, 0n), { membro: B, status: 'pendente' }];
    const out = aplicarFalhas(rs, [A, B, C]);
    expect(out.map((r) => r.status)).toEqual(['emitido', 'falhou', 'falhou']);
    expect(out.slice(1).map((r) => r.erro)).toEqual(['não enviado', 'não enviado']);
  });
  it('não mexe em quem já emitiu nem reenvia', () => {
    expect(aplicarFalhas([ok(A, 0n)], [A])[0]).toEqual(ok(A, 0n));
  });
});

describe('ehRecusa', () => {
  it.each([
    [{ code: 4001 }], [{ name: 'UserRejectedRequestError' }], [new Error('User rejected the request.')],
    [{ message: 'x', cause: { code: 4001 } }], [new Error('você recusou na MetaMask')],
  ])('reconhece %j', (e) => expect(ehRecusa(e)).toBe(true));
  it.each([[new Error('insufficient funds')], [undefined], ['boom']])('não confunde %j', (e) => expect(ehRecusa(e)).toBe(false));
});

it('guarda e lê o envio (bigint ida e volta), só para o mesmo contrato', () => {
  guardarEnvio(A, [ok(B, 7n), { membro: C, status: 'pendente' }]);
  expect(lerEnvio(A)[0].tokenId).toBe(7n);
  expect(lerEnvio(A)[1].status).toBe('pendente');
  expect(lerEnvio(C)).toEqual([]);
});
