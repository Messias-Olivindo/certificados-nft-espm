import { describe, expect, it } from 'vitest';
import type { Address, IssuanceResult } from '../../contracts/types';
import { NETWORK } from '../../chain/network';
import { STATUS_UNKNOWN, applyFailures, causeError, merge, isRefusal, messageError, nextStep, translateRow, saveSubmission, readSubmission } from './submission';

const [A, B, C] = ['0x' + 'a'.repeat(40), '0x' + 'b'.repeat(40), '0x' + 'c'.repeat(40)] as Address[];
const ok = (member: Address, id: bigint): IssuanceResult => ({ membro: member, status: 'emitido', tokenId: id, txHash: '0xdef' });

describe('aplicarFalhas', () => {
  it('(a) 2º falha, 3º emite: preserva [emitido, falhou, emitido]', () => {
    const rs = [ok(A, 0n), { membro: B, status: 'falhou' as const, erro: 'sem saldo' }, ok(C, 1n)];
    expect(applyFailures(rs, [A, B, C]).map((r) => r.status)).toEqual(['emitido', 'falhou', 'emitido']);
  });
  it('(b) rejeição no 2º: o 2º (pendente) e o 3º (nunca reportado) viram falhou "não enviado"', () => {
    const rs: IssuanceResult[] = [ok(A, 0n), { membro: B, status: 'pendente' }];
    const out = applyFailures(rs, [A, B, C]);
    expect(out.map((r) => r.status)).toEqual(['emitido', 'falhou', 'falhou']);
    expect(out.slice(1).map((r) => r.erro)).toEqual(['não enviado', 'não enviado']);
  });
  it('D3: pendente COM txHash vira "situação desconhecida" (guarda a tx); sem txHash e sem erro continua "não enviado"', () => {
    const rs: IssuanceResult[] = [{ membro: A, status: 'pendente', txHash: '0xabc' }, { membro: B, status: 'pendente' }];
    const out = applyFailures(rs, [A, B]);
    expect(out[0]).toEqual({ membro: A, status: 'falhou', txHash: '0xabc', erro: STATUS_UNKNOWN });
    expect(out[1]).toEqual({ membro: B, status: 'falhou', erro: 'não enviado' });
  });
  it('pendente SEM txHash que traz erro da cadeia mantém o erro (não vira "não enviado")', () => {
    const error = 'espere a transação pendente';
    const out = applyFailures([{ membro: A, status: 'pendente', erro: error }], [A]);
    expect(out[0]).toEqual({ membro: A, status: 'falhou', erro: error });
  });
  it('não mexe em quem já emitiu nem reenvia', () => {
    expect(applyFailures([ok(A, 0n)], [A])[0]).toEqual(ok(A, 0n));
  });
});

describe('ehRecusa', () => {
  it.each([
    [{ code: 4001 }], [{ name: 'UserRejectedRequestError' }], [new Error('User rejected the request.')],
    [{ message: 'x', cause: { code: 4001 } }], [new Error('você recusou na MetaMask')],
  ])('reconhece %j', (e) => expect(isRefusal(e)).toBe(true));
  it.each([[new Error('insufficient funds')], [undefined], ['boom']])('não confunde %j', (e) => expect(isRefusal(e)).toBe(false));
});

it('guarda e lê o envio (bigint ida e volta), só para o mesmo contrato', () => {
  saveSubmission(A, [ok(B, 7n), { membro: C, status: 'pendente' }]);
  expect(readSubmission(A)[0].tokenId).toBe(7n);
  expect(readSubmission(A)[1].status).toBe('pendente');
  expect(readSubmission(C)).toEqual([]);
});

describe('mensagemErro', () => {
  it('traduz por tipo e nunca mostra o texto cru', () => {
    const raw = 'MetaMask Tx Signature: boom internal';
    expect(messageError(new Error(raw))).not.toContain('boom');
    expect(messageError(new Error('Failed to fetch'))).toContain('Não consegui falar com a rede. Tente de novo.');
    expect(messageError({ code: 4001 }, true)).toContain('Você recusou o pedido na MetaMask.');
    expect(messageError(new Error(raw), true)).not.toContain('boom');
  });
  it('não afirma que quem não aparece como emitido não foi enviado', () => {
    expect(messageError(new Error('x'))).not.toContain('Quem não aparece como');
  });
});

// ---------- T-10 volta 1, item 5 ----------
const NETWORK_WRONG = `A MetaMask está em outra rede. Este site só funciona na ${NETWORK.nome}: aceite a troca de rede na MetaMask e clique em conectar de novo.`;

describe('item 5a: rede errada', () => {
  it('é uma causa própria (também dentro de cause) e não vira "outro" nem "rede"', () => {
    expect(causeError(new Error(NETWORK_WRONG))).toBe('rede-errada');
    expect(causeError(new Error('x', { cause: new Error(NETWORK_WRONG) }))).toBe('rede-errada');
    expect(causeError(new Error('Failed to fetch'))).toBe('rede');
  });
  it('ao entregar: cita a rede pelo nome e mantém o texto da situação de cada carteira', () => {
    const t = messageError(new Error(NETWORK_WRONG));
    expect(t).toContain(`A MetaMask está em outra rede. Este site só funciona na ${NETWORK.nome}.`);
    expect(t).toContain('situação de cada carteira');
    expect(t).not.toContain('aceite a troca'); // nada de texto cru da cadeia
  });
  it('ao publicar: diz que nada foi publicado e não manda conferir o Etherscan', () => {
    const t = messageError(new Error(NETWORK_WRONG), true);
    expect(t).toBe(`A MetaMask está em outra rede. Este site só funciona na ${NETWORK.nome}. Nada foi publicado.`);
    expect(t).not.toMatch(/Etherscan/);
  });
  it('próximo passo: abrir a MetaMask, escolher a rede e clicar no botão certo', () => {
    expect(nextStep('rede-errada', true)).toBe(`abra a MetaMask, escolha a rede ${NETWORK.nome} e clique de novo em "Publicar meu contrato".`);
    expect(nextStep('rede-errada', false)).toBe(`abra a MetaMask, escolha a rede ${NETWORK.nome} e clique de novo em "Tentar de novo só os que falharam".`);
  });
});

describe('item 5c: traduzirLinha', () => {
  it.each([
    ['a simulação recusou: OwnableUnauthorizedAccount', /não é a dona deste contrato.*Próximo passo: conecte a carteira que publicou/],
    ['a simulação recusou: execution reverted', /o contrato recusou sem dizer o motivo.*Próximo passo: confira se a carteira conectada é a que publicou o contrato e se o endereço do membro é uma carteira pessoal \(MetaMask\)/],
    ['a simulação recusou: reverted', /o contrato recusou sem dizer o motivo/],
    ['Saldo insuficiente na carteira. Pegue ETH de teste no faucet: https://x.example/faucet', /sem SepoliaETH suficiente para pagar a taxa.*Próximo passo: pegue no faucet/],
  ])('%s → português com próximo passo', (raw, expected) => {
    const t = translateRow(raw);
    expect(t.texto).toMatch(expected);
    expect(t.texto).not.toMatch(/reverted|Ownable|https?:/);
    expect(t.cru).toBeUndefined();
  });
  it('o que não casa passa sem mudar (inclusive o que já está em português)', () => {
    for (const t of ['sem saldo', 'recusado', 'não enviado', 'a transação reverteu na blockchain', 'este endereço não aceita certificados (é um contrato ou conta especial)'])
      expect(translateRow(t)).toEqual({ texto: t });
  });
  it.each(['nonce too low', 'An internal error was received.', 'Nonce provided for the transaction is lower than the current nonce of the account.'])(
    'texto cru que não é reconhecido (%s) vira português com próximo passo e o cru fica à parte', (raw) => {
      const t = translateRow(raw);
      expect(t.texto).toBe('o envio para esta carteira falhou. Próximo passo: tente de novo só os que falharam.');
      expect(t.cru).toBe(raw);
    });
});

// ---------- T-10 volta 1, item 6 ----------
describe('mesclar: quem já está na blockchain não é rebaixado', () => {
  const skipped = (member: Address): IssuanceResult => ({ membro: member, status: 'pulado-ja-tem' });
  it('emitido e pulado-ja-tem resistem a pendente e falhou', () => {
    const base = [ok(A, 0n), skipped(B)];
    for (const newValue of ['pendente', 'falhou'] as const) {
      const out = merge(base, [{ membro: A, status: newValue, erro: 'x' }, { membro: B.toUpperCase().replace('0X', '0x') as Address, status: newValue }]);
      expect(out.map((r) => r.status)).toEqual(['emitido', 'pulado-ja-tem']);
    }
  });
  it('emitido PODE entrar no lugar de pendente, falhou ou pulado; pulado entra no lugar de pendente e falhou', () => {
    const out = merge([{ membro: A, status: 'pendente' }, { membro: B, status: 'falhou', erro: 'x' }, skipped(C)], [ok(A, 5n), skipped(B), ok(C, 7n)]);
    expect(out.map((r) => r.status)).toEqual(['emitido', 'pulado-ja-tem', 'emitido']);
    expect(out[0].tokenId).toBe(5n);
    expect(out[2].tokenId).toBe(7n);
  });
  it('pulado não substitui emitido: guarda o txHash e o tokenId (o card do início conta só "emitido")', () => {
    const issued: IssuanceResult = { membro: C, status: 'emitido', tokenId: 1n, txHash: '0xc' };
    const out = merge([issued], [skipped(C)]);
    expect(out).toEqual([issued]);
  });
  it('aplicarFalhas (que usa mesclar) não rebaixa quem emitiu mesmo que o envio tenha rejeitado', () => {
    const out = applyFailures([ok(A, 0n)], [A, B]);
    expect(out.map((r) => r.status)).toEqual(['emitido', 'falhou']);
  });
  it('troca normal continua: falhou vira emitido e pendente vira falhou', () => {
    expect(merge([{ membro: A, status: 'pendente' }], [{ membro: A, status: 'falhou', erro: 'x' }])[0].status).toBe('falhou');
  });
});
