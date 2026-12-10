import { describe, expect, it } from 'vitest';
import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';
import { SITUACAO_DESCONHECIDA, aplicarFalhas, ehRecusa, mensagemErro, guardarEnvio, lerEnvio } from './envio';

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
  it('D3: pendente COM txHash vira "situação desconhecida" (guarda a tx); sem txHash e sem erro continua "não enviado"', () => {
    const rs: ResultadoEmissao[] = [{ membro: A, status: 'pendente', txHash: '0xabc' }, { membro: B, status: 'pendente' }];
    const out = aplicarFalhas(rs, [A, B]);
    expect(out[0]).toEqual({ membro: A, status: 'falhou', txHash: '0xabc', erro: SITUACAO_DESCONHECIDA });
    expect(out[1]).toEqual({ membro: B, status: 'falhou', erro: 'não enviado' });
  });
  it('pendente SEM txHash que traz erro da cadeia mantém o erro (não vira "não enviado")', () => {
    const erro = 'espere a transação pendente';
    const out = aplicarFalhas([{ membro: A, status: 'pendente', erro }], [A]);
    expect(out[0]).toEqual({ membro: A, status: 'falhou', erro });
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

describe('mensagemErro', () => {
  it('traduz por tipo e nunca mostra o texto cru', () => {
    const cru = 'MetaMask Tx Signature: boom internal';
    expect(mensagemErro(new Error(cru))).not.toContain('boom');
    expect(mensagemErro(new Error('Failed to fetch'))).toContain('Não consegui falar com a rede. Tente de novo.');
    expect(mensagemErro({ code: 4001 }, true)).toContain('Você recusou o pedido na MetaMask.');
    expect(mensagemErro(new Error(cru), true)).not.toContain('boom');
  });
  it('não afirma que quem não aparece como emitido não foi enviado', () => {
    expect(mensagemErro(new Error('x'))).not.toContain('Quem não aparece como');
  });
});
