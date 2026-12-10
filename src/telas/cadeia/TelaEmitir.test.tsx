import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';

const m = vi.hoisted(() => ({ emitir: vi.fn(), validar: vi.fn() }));
vi.mock('../../cadeia', () => ({
  cadeia: { emitir: m.emitir, validarEnderecos: m.validar, linkExplorador: (a: string, t: string) => `https://x/${t}/${a}` },
}));
import { TelaEmitir } from './TelaEmitir';

const [A, B, C] = ['0x' + 'a'.repeat(40), '0x' + 'b'.repeat(40), '0x' + 'c'.repeat(40)] as Endereco[];
const CONTRATO = ('0x' + '1'.repeat(40)) as Endereco;
const validarOk = (ms: Endereco[]) => ({ validos: ms, erros: [] });
const CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const OUTRO_CID = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';
const base = { contrato: CONTRATO, cidJson: CID, resultados: [] as ResultadoEmissao[] };

// Faz o papel do Assistente: guarda o estado e pode desmontar/remontar a tela sem perdê-lo.
function Pai({ inicial, mostrar, spy }: { inicial: typeof base; mostrar: boolean; spy: (p: unknown) => void }) {
  const [estado, setEstado] = useState(inicial);
  const atualizar = (p: Partial<typeof base>) => { spy(p); setEstado((e) => ({ ...e, ...p })); };
  return mostrar ? <TelaEmitir estado={estado} atualizar={atualizar} /> : null;
}
function montar(estado = base) {
  const atualizar = vi.fn();
  const r = render(<Pai inicial={estado} mostrar spy={atualizar} />);
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  return Object.assign(atualizar, { mostrar: (v: boolean) => r.rerender(<Pai inicial={estado} mostrar={v} spy={atualizar} />) });
}
const botao = () => screen.getByRole('button', { name: /^Emit(ir|indo)/ }) as HTMLButtonElement;
const resolvido = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };

beforeEach(() => { m.emitir.mockReset(); m.validar.mockReset(); localStorage.clear(); });
afterEach(cleanup);

it('(a) o 2º falha e o 3º emite: tela mostra [emitido, falhou, emitido] e segue', async () => {
  m.validar.mockReturnValue(validarOk([A, B, C]));
  m.emitir.mockImplementation(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    prog({ membro: ms[1], status: 'falhou', erro: 'sem saldo' });
    prog({ membro: ms[2], status: 'emitido', tokenId: 1n, txHash: '0xc' });
    return [];
  });
  const atualizar = montar();
  fireEvent.click(botao());
  await resolvido();
  const ultimo = atualizar.mock.calls.at(-1)![0].resultados as ResultadoEmissao[];
  expect(ultimo.map((r) => r.status)).toEqual(['emitido', 'falhou', 'emitido']);
  expect(screen.getByText(/falhou: sem saldo/)).toBeTruthy();
  expect(m.emitir.mock.calls[0][2]).toBe(`ipfs://${CID}`);
});

it('(b) recusa no 2º: o 2º e o 3º ficam falhou "não enviado" e a mensagem diz que recusou', async () => {
  m.validar.mockReturnValue(validarOk([A, B, C]));
  m.emitir.mockImplementation(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
  });
  const atualizar = montar();
  fireEvent.click(botao());
  await resolvido();
  const ultimo = atualizar.mock.calls.at(-1)![0].resultados as ResultadoEmissao[];
  expect(ultimo.map((r) => [r.status, r.erro])).toEqual([['emitido', undefined], ['falhou', 'não enviado'], ['falhou', 'não enviado']]);
  expect(screen.getByText(/você recusou o pedido na MetaMask: os demais não foram enviados/i)).toBeTruthy();
});

it('(c) qualquer erro de validação: mostra o erro, Emitir desabilitado, emitir nunca chamado', () => {
  m.validar.mockReturnValue({ validos: [A], erros: [{ linha: 2, texto: '0xzzz', motivo: 'endereço inválido' }] });
  montar();
  expect(screen.getByText(/endereço inválido/)).toBeTruthy();
  expect(botao().disabled).toBe(true);
  fireEvent.click(botao());
  expect(m.emitir).not.toHaveBeenCalled();
});

it('com erro na lista: mostra os válidos com contagem, Emitir desabilitado, emitir nunca chamado', () => {
  m.validar.mockReturnValue({ validos: [A, B], erros: [{ linha: 3, texto: '0xzzz', motivo: 'endereço inválido' }] });
  montar();
  expect(screen.getByText(/2 endereços válidos de 3 linhas/)).toBeTruthy();
  expect(screen.getByText(A)).toBeTruthy();
  expect(screen.getByText(B)).toBeTruthy();
  expect(screen.getByText(/Corrija as linhas com erro para poder emitir/)).toBeTruthy();
  expect(botao().disabled).toBe(true);
  fireEvent.click(botao());
  expect(m.emitir).not.toHaveBeenCalled();
});

it('D3: pendente com txHash vira "situação desconhecida", fica fora do "tentar de novo" e exige a caixa', async () => {
  m.validar.mockReturnValue(validarOk([A, B]));
  m.emitir.mockImplementation(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => {
    prog({ membro: ms[0], status: 'pendente', txHash: '0xno-ar' });
    throw new Error('Failed to fetch');
  });
  montar();
  fireEvent.click(botao());
  await resolvido();
  expect(screen.getByText(/situação desconhecida: confira a transação no Etherscan/)).toBeTruthy();
  expect(screen.getByText(/falhou: não enviado/)).toBeTruthy(); // o B nunca saiu
  expect(screen.getByRole('button', { name: /Tentar de novo só os que falharam \(1\)/ })).toBeTruthy(); // só o B
  expect(screen.getByText(/um envio foi interrompido/i)).toBeTruthy();
  expect(botao().disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(botao().disabled).toBe(false);
});

it('zero endereços e CID vazio desabilitam', () => {
  m.validar.mockReturnValue(validarOk([]));
  montar();
  expect(botao().disabled).toBe(true);
  m.validar.mockReturnValue(validarOk([A]));
  fireEvent.change(screen.getByLabelText(/CID/), { target: { value: '' } });
  expect(botao().disabled).toBe(true);
});

it('dois cliques seguidos chamam emitir UMA vez', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  let fim!: () => void;
  m.emitir.mockImplementation(() => new Promise((r) => { fim = () => r([{ membro: A, status: 'emitido' }]); }));
  montar();
  const b = botao();
  fireEvent.click(b);
  fireEvent.click(b);
  expect(m.emitir).toHaveBeenCalledTimes(1);
  expect(botao().disabled).toBe(true);
  await act(async () => fim());
  expect(m.emitir).toHaveBeenCalledTimes(1);
});

it('envio interrompido (resultados com pendente): avisa e só libera depois da caixa de confirmação', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar({ ...base, resultados: [{ membro: A, status: 'pendente' }] });
  expect(screen.getByText(/um envio foi interrompido/i)).toBeTruthy();
  expect(botao().disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(botao().disabled).toBe(false);
});

it('D1: trocar de passo no meio do envio e voltar: sem "interrompido", botões travados; ao fim mostra emitido', async () => {
  m.validar.mockReturnValue(validarOk([A, B]));
  let fim!: () => void;
  m.emitir.mockImplementation((_c, ms: Endereco[]) => new Promise((r) => { fim = () => r(ms.map((membro) => ({ membro, status: 'emitido', tokenId: 0n, txHash: '0xa' }))); }));
  const t = montar();
  fireEvent.click(botao());
  t.mostrar(false); // o Assistente desmonta ao trocar de passo
  t.mostrar(true);
  expect(screen.queryByText(/um envio foi interrompido/i)).toBeNull();
  expect(botao().disabled).toBe(true);
  await act(async () => fim());
  expect(screen.queryByText(/um envio foi interrompido/i)).toBeNull();
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  expect(screen.queryByText(/falhou/)).toBeNull();
});

const mudarCid = (v: string) => fireEvent.change(screen.getByLabelText('CID do JSON deste lote'), { target: { value: v } });

it('D4: CID "abc" é recusado (Emitir desabilitado, mensagem de formato)', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  mudarCid('abc');
  expect(screen.getByText(/formato inválido/)).toBeTruthy();
  expect(botao().disabled).toBe(true);
});

it('D4: CID válido igual ao conferido no passo 2 não pede a caixa', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  expect(screen.queryByText(/não foi conferido nos gateways/)).toBeNull();
  expect(botao().disabled).toBe(false);
});

it('D4: CID válido diferente do conferido pede a caixa; sem marcar não emite, marcada libera', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  mudarCid(OUTRO_CID);
  expect(screen.getByText(/Este CID não foi conferido nos gateways: se estiver errado, TODOS os certificados do lote saem com endereço quebrado e isso não tem conserto\./)).toBeTruthy();
  expect(botao().disabled).toBe(true);
  fireEvent.click(screen.getByLabelText(/Confirmo que abri esse CID e funciona/));
  expect(botao().disabled).toBe(false);
  mudarCid(CID); // volta ao conferido: caixa some
  expect(screen.queryByText(/não foi conferido nos gateways/)).toBeNull();
});
