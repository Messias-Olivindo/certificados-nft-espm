import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Address, IssuanceResult } from '../../contracts/types';

const m = vi.hoisted(() => ({ emitir: vi.fn(), validar: vi.fn(), estimar: vi.fn() }));
vi.mock('../../chain', () => ({
  chain: { emitir: m.emitir, validarEnderecos: m.validar, estimar: m.estimar, linkExplorador: (a: string, t: string) => `https://x/${t}/${a}` },
}));
import { IssueScreen } from './IssueScreen';
import { save, clearSession } from '../../session/storage';

const [A, B, C] = ['0x' + 'a'.repeat(40), '0x' + 'b'.repeat(40), '0x' + 'c'.repeat(40)] as Address[];
const CONTRACT = ('0x' + '1'.repeat(40)) as Address;
const validateOk = (ms: Address[]) => ({ validos: ms, erros: [] });
const CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const OTHER_CID = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';
const base = { contrato: CONTRACT, cidJson: CID, resultados: [] as IssuanceResult[] };

// Faz o papel do Assistente: guarda o estado e pode desmontar/remontar a tela sem perdê-lo.
function Parent({ inicial: initial, mostrar: show, spy, trava: lock }: { inicial: typeof base; mostrar: boolean; spy: (p: unknown) => void; trava?: string }) {
  const [state, setState] = useState(initial);
  const update = (p: Partial<typeof base>) => { spy(p); setState((e) => ({ ...e, ...p })); };
  return show ? <IssueScreen state={state} update={update} lockVerification={lock} /> : null;
}
function build(state = base, lock?: string) {
  const update = vi.fn();
  const r = render(<Parent inicial={state} mostrar spy={update} trava={lock} />);
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  return Object.assign(update, { mostrar: (v: boolean) => r.rerender(<Parent inicial={state} mostrar={v} spy={update} trava={lock} />) });
}
const button = () => screen.getByRole('button', { name: /^Entreg(ar|ando)/ }) as HTMLButtonElement;
// A entrega passa pela folha de confirmação: clica no gatilho e depois em "Entregar agora".
const deliver = () => { fireEvent.click(button()); fireEvent.click(screen.getByRole('button', { name: 'Entregar agora' })); };
const resolved = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };

beforeEach(() => {
  m.emitir.mockReset(); m.validar.mockReset(); m.estimar.mockReset(); localStorage.clear(); clearSession();
  m.estimar.mockResolvedValue({ custoWei: 0n, faltaWei: 0n }); // sem isto o aviso de saldo (item 4b) leria `undefined` do mock
});
afterEach(cleanup);

it('(a) o 2º falha e o 3º emite: tela mostra [emitido, falhou, emitido] e segue', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  m.emitir.mockImplementation(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    prog({ membro: ms[1], status: 'falhou', erro: 'sem saldo' });
    prog({ membro: ms[2], status: 'emitido', tokenId: 1n, txHash: '0xc' });
    return [];
  });
  const update = build();
  deliver();
  await resolved();
  const ultimo = update.mock.calls.at(-1)![0].resultados as IssuanceResult[];
  expect(ultimo.map((r) => r.status)).toEqual(['emitido', 'falhou', 'emitido']);
  expect(screen.getByText(/falhou: sem saldo/)).toBeTruthy();
  expect(m.emitir.mock.calls[0][2]).toBe(`ipfs://${CID}`);
});

it('(b) recusa no 2º: o 2º e o 3º ficam falhou "não enviado" e a mensagem diz que recusou', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  m.emitir.mockImplementation(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
  });
  const update = build();
  deliver();
  await resolved();
  const ultimo = update.mock.calls.at(-1)![0].resultados as IssuanceResult[];
  expect(ultimo.map((r) => [r.status, r.erro])).toEqual([['emitido', undefined], ['falhou', 'não enviado'], ['falhou', 'não enviado']]);
  expect(screen.getByText(/você recusou o pedido na MetaMask: os demais não foram enviados/i)).toBeTruthy();
});

it('(c) qualquer erro de validação: mostra o erro, Emitir desabilitado, emitir nunca chamado', () => {
  m.validar.mockReturnValue({ validos: [A], erros: [{ linha: 2, texto: '0xzzz', motivo: 'endereço inválido' }] });
  build();
  expect(screen.getByText(/endereço inválido/)).toBeTruthy();
  expect(button().disabled).toBe(true);
  fireEvent.click(button());
  expect(m.emitir).not.toHaveBeenCalled();
});

it('com erro na lista: mostra os válidos com contagem, Emitir desabilitado, emitir nunca chamado', () => {
  m.validar.mockReturnValue({ validos: [A, B], erros: [{ linha: 3, texto: '0xzzz', motivo: 'endereço inválido' }] });
  build();
  expect(screen.getByText(/2 endereços válidos de 3 linhas/)).toBeTruthy();
  expect(screen.getByText(A)).toBeTruthy();
  expect(screen.getByText(B)).toBeTruthy();
  expect(screen.getByText(/Corrija as linhas com erro para poder emitir/)).toBeTruthy();
  expect(button().disabled).toBe(true);
  fireEvent.click(button());
  expect(m.emitir).not.toHaveBeenCalled();
});

it('D3: pendente com txHash vira "situação desconhecida", fica fora do "tentar de novo" e exige a caixa', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  m.emitir.mockImplementation(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => {
    prog({ membro: ms[0], status: 'pendente', txHash: '0xno-ar' });
    throw new Error('Failed to fetch');
  });
  build();
  deliver();
  await resolved();
  expect(screen.getByText(/situação desconhecida: confira a transação no Etherscan/)).toBeTruthy();
  expect(screen.getByText(/falhou: não enviado/)).toBeTruthy(); // o B nunca saiu
  expect(screen.getByRole('button', { name: /Tentar de novo só os que falharam \(1\)/ })).toBeTruthy(); // só o B
  expect(screen.getByText(/um envio foi interrompido/i)).toBeTruthy();
  expect(button().disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(button().disabled).toBe(false);
});

it('zero endereços e CID vazio desabilitam', () => {
  m.validar.mockReturnValue(validateOk([]));
  build();
  expect(button().disabled).toBe(true);
  m.validar.mockReturnValue(validateOk([A]));
  cleanup();
  build({ ...base, cidJson: undefined as unknown as string });
  expect(button().disabled).toBe(true);
});

it('dois cliques seguidos chamam emitir UMA vez', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  let end!: () => void;
  m.emitir.mockImplementation(() => new Promise((r) => { end = () => r([{ membro: A, status: 'emitido' }]); }));
  build();
  fireEvent.click(button());
  const confirm = screen.getByRole('button', { name: 'Entregar agora' });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(m.emitir).toHaveBeenCalledTimes(1);
  expect(button().disabled).toBe(true);
  await act(async () => end());
  expect(m.emitir).toHaveBeenCalledTimes(1);
});

it('envio interrompido (resultados com pendente): avisa e só libera depois da caixa de confirmação', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build({ ...base, resultados: [{ membro: A, status: 'pendente' }] });
  expect(screen.getByText(/um envio foi interrompido/i)).toBeTruthy();
  expect(button().disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(button().disabled).toBe(false);
});

it('D1: trocar de passo no meio do envio e voltar: sem "interrompido", botões travados; ao fim mostra emitido', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  let end!: () => void;
  m.emitir.mockImplementation((_c, ms: Address[]) => new Promise((r) => { end = () => r(ms.map((member) => ({ membro: member, status: 'emitido', tokenId: 0n, txHash: '0xa' }))); }));
  const t = build();
  deliver();
  t.mostrar(false); // o Assistente desmonta ao trocar de passo
  t.mostrar(true);
  expect(screen.queryByText(/um envio foi interrompido/i)).toBeNull();
  expect(button().disabled).toBe(true);
  await act(async () => end());
  expect(screen.queryByText(/um envio foi interrompido/i)).toBeNull();
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  expect(screen.queryByText(/falhou/)).toBeNull();
});

const fieldCid = () => screen.getByLabelText('CID do JSON deste lote') as HTMLInputElement;

it('D4: CID "abc" na Sessão é recusado (Emitir desabilitado, mensagem manda ao painel)', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build({ ...base, cidJson: 'abc' });
  expect(screen.getByText(/formato inválido/).textContent).toContain('Já tenho os códigos (CID)');
  expect(button().disabled).toBe(true);
});

it('item 1: CID da Sessão vazio avisa e manda ao painel; Emitir desabilitado', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build({ ...base, cidJson: undefined as unknown as string });
  expect(screen.getByText(/Ainda não há código do JSON/).textContent).toContain('Já tenho os códigos (CID)');
  expect(button().disabled).toBe(true);
});

it('D4: o campo do CID é só leitura e mostra o da Sessão; digitar outro CID NÃO muda o que é emitido', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockResolvedValue([{ membro: A, status: 'emitido' }]);
  build();
  expect(fieldCid().readOnly).toBe(true);
  expect(fieldCid().value).toBe(CID);
  fireEvent.change(fieldCid(), { target: { value: OTHER_CID } });
  expect(fieldCid().value).toBe(CID); // o React reverte: o valor controlado é o da Sessão
  expect(screen.getByText(`ipfs://${CID}`)).toBeTruthy();
  deliver();
  await resolved();
  expect(m.emitir.mock.calls[0][2]).toBe(`ipfs://${CID}`);
});

it('item 1: a caixa "Confirmo que abri esse CID" não existe, com CID igual, outro CID digitado ou inválido', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build();
  fireEvent.change(fieldCid(), { target: { value: OTHER_CID } });
  expect(screen.queryByLabelText(/Confirmo que abri/)).toBeNull();
  expect(screen.queryByText(/não foi conferido nos gateways/)).toBeNull();
  cleanup();
  build({ ...base, cidJson: 'abc' });
  expect(screen.queryByLabelText(/Confirmo que abri/)).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
});

// ---------- T-10 ----------
const REASON = 'Conferindo os códigos no IPFS…';

it('item 1: com travaConferencia o botão fica desabilitado, o motivo aparece ao lado e emitir nunca é chamado', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build(base, REASON);
  expect(button().disabled).toBe(true);
  const reason = screen.getByText(REASON);
  expect(button().getAttribute('aria-describedby')).toBe(reason.id);
  expect(button().parentElement).toBe(reason.parentElement); // ao lado do botão
  fireEvent.click(button());
  expect(m.emitir).not.toHaveBeenCalled();
});

it('item 1: sem travaConferencia o mesmo cenário libera (a trava vem só da prop)', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build();
  expect(button().disabled).toBe(false);
  expect(screen.queryByText(REASON)).toBeNull();
});

it('item 1: a trava também bloqueia "Tentar de novo só os que falharam"', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build({ ...base, resultados: [{ membro: A, status: 'falhou', erro: 'recusado' }] }, REASON);
  const retry = screen.getByRole('button', { name: /Tentar de novo só os que falharam/ }) as HTMLButtonElement;
  expect(retry.disabled).toBe(true);
  fireEvent.click(retry);
  expect(m.emitir).not.toHaveBeenCalled();
});

it('item 1: a trava que chega no meio (conferindo → libera) destrava sem remontar', () => {
  m.validar.mockReturnValue(validateOk([A]));
  const { rerender } = render(<IssueScreen state={base} update={vi.fn()} lockVerification={REASON} />);
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'x' } });
  expect(button().disabled).toBe(true);
  rerender(<IssueScreen state={base} update={vi.fn()} lockVerification={undefined} />);
  expect(button().disabled).toBe(false);
});

it('item 4: o campo do CID do JSON tem o botão "O que é este código?" (sem "CID" visível) e ele abre o cartão', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build();
  expect(screen.queryByRole('button', { name: 'O que é um CID?' })).toBeNull(); // "CID" novo só no kit e no painel "Já tenho os códigos (CID)"
  const button = screen.getByRole('button', { name: 'O que é este código?' });
  expect(button.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('note').textContent).toMatch(/endereço de um arquivo guardado na internet/);
});

it('item 7: o principal é "Entregar aos membros" com a contagem; o "tentar de novo" é secundário; só 1 principal', () => {
  m.validar.mockReturnValue(validateOk([]));
  const { container } = render(<IssueScreen state={{ ...base, resultados: [{ membro: A, status: 'falhou', erro: 'x' }] }} update={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Entregar aos membros' }).className).toContain('botao-principal');
  m.validar.mockReturnValue(validateOk([A, B, C]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  expect(screen.getByRole('button', { name: 'Entregar a 3 membros' })).toBeTruthy();
  m.validar.mockReturnValue(validateOk([A]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'outro' } });
  expect(screen.getByRole('button', { name: 'Entregar a 1 membro' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Tentar de novo só os que falharam/ }).className).not.toContain('botao-principal');
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
  expect([...container.querySelectorAll('button:not(.ui-ajuda-btn)')].every((b) => b.classList.contains('botao'))).toBe(true); // nenhum <button> cru: todos vêm do Botao
});

it('item 7: recusa na MetaMask → "Próximo passo" manda clicar de novo', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockRejectedValue(Object.assign(new Error('User rejected the request.'), { code: 4001 }));
  build();
  deliver();
  await resolved();
  const alert = screen.getByText(/Você recusou o pedido na MetaMask/).closest('[role=alert]')!;
  expect(alert.textContent).toMatch(/Próximo passo: clique de novo em "Tentar de novo só os que falharam"/);
});

it('item 7: erro de rede → "Próximo passo" manda conferir a internet', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockRejectedValue(new TypeError('Failed to fetch'));
  build();
  deliver();
  await resolved();
  expect(screen.getByText(/Não consegui falar com a rede/).closest('[role=alert]')!.textContent).toMatch(/Próximo passo: confira a sua internet/);
});

it('item 7: saldo insuficiente → mostra quanto falta (estimar) e o link do faucet', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockRejectedValue(Object.assign(new Error('insufficient funds for gas * price + value'), { name: 'InsufficientFundsError' }));
  m.estimar.mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n });
  build();
  deliver();
  await waitFor(() => expect(screen.getByText(/ficou sem SepoliaETH/)).toBeTruthy());
  const alert = screen.getByText(/ficou sem SepoliaETH/).closest('[role=alert]') as HTMLElement;
  expect(m.estimar).toHaveBeenCalledWith({ emitir: 1 });
  expect(alert.textContent).toContain('0.002 ETH');
  const faucet = alert.querySelector('a') as HTMLAnchorElement;
  expect(faucet.getAttribute('href')).toMatch(/faucet/);
  expect(faucet.getAttribute('rel')).toBe('noopener noreferrer');
});

it('item 7: saldo insuficiente e a cadeia não consegue estimar: o aviso e o faucet aparecem mesmo assim', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockRejectedValue(new Error('insufficient funds'));
  m.estimar.mockRejectedValue(new Error('rpc fora'));
  build();
  deliver();
  await waitFor(() => expect(screen.getByText(/ficou sem SepoliaETH/)).toBeTruthy());
  expect(screen.getByRole('link', { name: 'faucet' })).toBeTruthy();
});

// ---------- T-10 volta 1, item 4 (b, c): saldo na Emitir ----------
const MISSING = { custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n };

it('4b: falta saldo para o lote → aviso com "0.002 ETH", o N de membros e o link do faucet; o botão NÃO trava', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  m.estimar.mockResolvedValue(MISSING);
  build();
  const notice = (await screen.findByText(/Faltam 0\.002 ETH na sua carteira para entregar a 2 membros/)).closest('[role=alert]') as HTMLElement;
  expect(m.estimar).toHaveBeenCalledWith({ emitir: 2 });
  const faucet = notice.querySelector('a') as HTMLAnchorElement;
  expect(faucet.getAttribute('href')).toMatch(/faucet/);
  expect(faucet.getAttribute('rel')).toBe('noopener noreferrer');
  expect(button().disabled).toBe(false);
});

it('4b: faltaWei 0 (inclui saldo = custo) → sem aviso; estimar que rejeita ou devolve undefined → sem aviso e sem erro', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  build();
  await resolved();
  expect(m.estimar).toHaveBeenCalledWith({ emitir: 1 });
  expect(screen.queryByText(/Faltam/)).toBeNull();
  cleanup();
  m.estimar.mockRejectedValue(new Error('rpc fora'));
  build();
  await resolved();
  expect(screen.queryByText(/Faltam/)).toBeNull();
  expect(button().disabled).toBe(false);
  cleanup();
  m.estimar.mockReset(); // o mock devolve undefined
  build();
  await resolved();
  expect(screen.queryByText(/Faltam/)).toBeNull();
});

it('4b: com erro de linha ou sem endereço não estima; resposta atrasada de uma lista antiga é descartada', async () => {
  m.validar.mockReturnValue({ validos: [A], erros: [{ linha: 2, texto: 'x', motivo: 'endereço inválido' }] });
  build();
  await resolved();
  expect(m.estimar).not.toHaveBeenCalled();
  cleanup();
  let responseOld!: (c: typeof MISSING) => void;
  m.estimar.mockImplementationOnce(() => new Promise((r) => { responseOld = r; })).mockResolvedValue({ custoWei: 0n, faltaWei: 0n });
  m.validar.mockReturnValue(validateOk([A]));
  build();
  m.validar.mockReturnValue(validateOk([A, B]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'duas' } });
  await resolved();
  await act(async () => responseOld(MISSING)); // chega depois: era para 1 membro
  expect(screen.queryByText(/Faltam/)).toBeNull();
});

it('4b: linha que falhou com "Saldo insuficiente" → depois do envio aparece o aviso de saldo com o faucet', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockResolvedValue([{ membro: A, status: 'falhou', erro: 'Saldo insuficiente na carteira. Pegue ETH de teste no faucet: https://x/faucet' }]);
  m.estimar.mockResolvedValue(MISSING);
  build();
  deliver();
  const notice = (await screen.findByText(/ficou sem SepoliaETH/)).closest('[role=alert]') as HTMLElement;
  expect(notice.textContent).toContain('0.002 ETH');
  expect(notice.querySelector('a')!.getAttribute('href')).toMatch(/faucet/);
});

it('4c (B4): o saldo acaba no meio do lote de 3 → estima só os 2 que falharam, não os 3', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  m.emitir.mockImplementation(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    throw Object.assign(new Error('insufficient funds'), { name: 'InsufficientFundsError' });
  });
  m.estimar.mockResolvedValue({ custoWei: 3n, faltaWei: 2_000_000_000_000_000n });
  build();
  deliver();
  await waitFor(() => expect(screen.getByText(/ficou sem SepoliaETH/)).toBeTruthy());
  expect(m.estimar).toHaveBeenLastCalledWith({ emitir: 2 });
});

// ---------- T-10 volta 1, item 5 ----------
it('5c: linhas com erro cru da cadeia aparecem em português com próximo passo; o texto cru NÃO aparece', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  m.emitir.mockResolvedValue([
    { membro: A, status: 'falhou', erro: 'a simulação recusou: execution reverted' },
    { membro: B, status: 'falhou', erro: 'a simulação recusou: OwnableUnauthorizedAccount' },
    { membro: C, status: 'falhou', erro: 'Saldo insuficiente na carteira. Pegue ETH de teste no faucet: https://x.example/faucet' },
  ]);
  build();
  deliver();
  const table = (await screen.findByRole('table')).textContent!;
  expect(table).toContain('o contrato recusou sem dizer o motivo');
  expect(table).toContain('confira se a carteira conectada é a que publicou o contrato');
  expect(table).toContain('a carteira conectada não é a dona deste contrato');
  expect(table).toContain('sem SepoliaETH suficiente para pagar a taxa');
  expect(table).not.toMatch(/reverted|OwnableUnauthorizedAccount|https:\/\/x\.example/);
});

it('5a: MetaMask em outra rede ao entregar → mensagem com o nome da rede e próximo passo (não "erro" genérico)', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockRejectedValue(new Error('A MetaMask está em outra rede. Este site só funciona na Sepolia: aceite a troca de rede na MetaMask e clique em conectar de novo.'));
  build();
  deliver();
  const alert = (await screen.findByText(/A MetaMask está em outra rede\. Este site só funciona na Sepolia\./)).closest('[role=alert]')!;
  expect(alert.textContent).toMatch(/Próximo passo: abra a MetaMask, escolha a rede Sepolia e clique de novo em "Tentar de novo só os que falharam"/);
  expect(screen.queryByText(/O envio parou por um erro/)).toBeNull();
});

// ---------- T-10 volta 1, item 6: re-entrega que falha não rebaixa "emitido" ----------
it('6: lote [A,B] emitido; entregar de novo e a re-entrega falha (rede) → A e B continuam "emitido ✓" e o estado nunca vê "falhou" para eles', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  m.emitir.mockResolvedValueOnce([{ membro: A, status: 'emitido', tokenId: 0n, txHash: '0xa' }, { membro: B, status: 'emitido', tokenId: 1n, txHash: '0xb' }]);
  const update = build();
  deliver();
  await resolved();
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  const antes = update.mock.calls.length;
  m.emitir.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  deliver();
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(2);
  const after = update.mock.calls.slice(antes).map((c) => c[0].resultados as IssuanceResult[]);
  expect(after.length).toBeGreaterThan(0);
  for (const rs of after) expect(rs.filter((r) => [A, B].includes(r.membro)).every((r) => r.status === 'emitido')).toBe(true);
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  expect(screen.queryByText(/falhou/)).toBeNull();
});

it('6: re-entrega devolvendo "falhou" para A e B também não os rebaixa; um membro NOVO C que falha aparece "falhou" sem afetar A e B', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  m.emitir.mockResolvedValueOnce([{ membro: A, status: 'emitido', tokenId: 0n }, { membro: B, status: 'emitido', tokenId: 1n }]);
  build();
  deliver();
  await resolved();
  m.emitir.mockResolvedValueOnce([{ membro: A, status: 'falhou', erro: 'sem saldo' }, { membro: B, status: 'falhou', erro: 'sem saldo' }]);
  deliver();
  await resolved();
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  expect(screen.queryByText(/falhou/)).toBeNull();
  m.validar.mockReturnValue(validateOk([A, B, C]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'com C' } });
  m.emitir.mockResolvedValueOnce([{ membro: C, status: 'falhou', erro: 'recusado' }]);
  deliver();
  await resolved();
  const rows = screen.getAllByRole('row').slice(1).map((tr) => tr.textContent!);
  expect(rows).toHaveLength(3);
  expect(rows[0]).toContain('emitido ✓');
  expect(rows[1]).toContain('emitido ✓');
  expect(rows[2]).toContain('falhou: recusado');
});

// ---------- T-10 volta 2 ----------
const skipped = (member: Address): IssuanceResult => ({ membro: member, status: 'pulado-ja-tem' });
const issued = (p: ReturnType<typeof build>) => (p.mock.calls.at(-1)![0].resultados as IssuanceResult[]).filter((r) => r.status === 'emitido');

it('item 1: re-entregar A e B (a cadeia devolve "pulado") mantém os 2 emitidos, com tokenId e txHash', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  m.emitir.mockImplementationOnce(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    prog({ membro: ms[1], status: 'emitido', tokenId: 1n, txHash: '0xb' });
    return [];
  });
  const update = build();
  deliver();
  await resolved();
  expect(issued(update)).toHaveLength(2);
  m.emitir.mockImplementationOnce(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => { ms.forEach((x) => prog(skipped(x))); return ms.map(skipped); });
  deliver();
  await resolved();
  const ultimo = update.mock.calls.at(-1)![0].resultados as IssuanceResult[];
  expect(ultimo.map((r) => r.status)).toEqual(['emitido', 'emitido']); // o card do início conta só "emitido"
  expect(ultimo.map((r) => [r.tokenId, r.txHash])).toEqual([[0n, '0xa'], [1n, '0xb']]);
});

it('item 2: entregar A,B e depois só C: a Sessão guarda os 3 (a entrega mescla, não substitui)', async () => {
  m.emitir.mockImplementation(async (_c, ms: Address[], _u, prog: (r: IssuanceResult) => void) => {
    ms.forEach((x, i) => prog({ membro: x, status: 'emitido', tokenId: BigInt(i), txHash: `0x${i}` }));
    return [];
  });
  m.validar.mockReturnValue(validateOk([A, B]));
  const update = build();
  deliver();
  await resolved();
  expect(issued(update)).toHaveLength(2);
  m.validar.mockReturnValue(validateOk([C]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'so c' } });
  deliver();
  await resolved();
  const ultimo = update.mock.calls.at(-1)![0].resultados as IssuanceResult[];
  expect(issued(update)).toHaveLength(3);
  expect(ultimo.map((r) => r.membro).sort()).toEqual([A, B, C].sort());
});

it('item 3: erro cru que não é reconhecido aparece em português; o cru só dentro de um <details> fechado', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  m.emitir.mockResolvedValue([{ membro: A, status: 'falhou', erro: 'An internal error was received.' }]);
  build();
  deliver();
  const table = await screen.findByRole('table');
  expect(table.textContent).toContain('o envio para esta carteira falhou. Próximo passo: tente de novo só os que falharam.');
  const det = table.querySelector('details') as HTMLDetailsElement;
  expect(det.open).toBe(false);
  expect(det.textContent).toContain('An internal error was received.');
  expect(table.textContent!.replace(det.textContent!, '')).not.toContain('An internal error');
});

// ---------- v2 redesign 2/4: folha de confirmação antes de entregar ----------
const agree = () => screen.getByRole('button', { name: 'Entregar agora' });
const sheet = () => screen.queryByRole('dialog');

it('folha (a): "Entregar a 3 membros" abre a folha e emitir tem 0 chamadas', () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  build();
  fireEvent.click(screen.getByRole('button', { name: 'Entregar a 3 membros' }));
  expect(sheet()).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Entregar a 3 membros?' })).toBeTruthy();
  expect(m.emitir).not.toHaveBeenCalled();
});

it('folha (b): "Entregar agora" chama emitir 1 vez com os 3 endereços e fecha a folha', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  m.emitir.mockResolvedValue([]);
  build();
  deliver();
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(1);
  expect(m.emitir.mock.calls[0][1]).toEqual([A, B, C]);
  expect(sheet()).toBeNull();
});

it('folha (c): "Voltar" fecha, 0 chamadas, e a lista de endereços continua como estava', () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  build();
  fireEvent.click(button());
  fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
  expect(sheet()).toBeNull();
  expect(m.emitir).not.toHaveBeenCalled();
  expect((screen.getByLabelText(/Endereços/) as HTMLTextAreaElement).value).toBe('qualquer');
  expect(screen.getByText(A)).toBeTruthy();
  expect(button().textContent).toBe('Entregar a 3 membros');
});

it('folha (d): Esc fecha como "Voltar", 0 chamadas, e o foco volta ao botão que abriu', () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  build();
  button().focus();
  fireEvent.click(button());
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Voltar' })); // o foco vai para "Voltar", não para o principal
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(sheet()).toBeNull();
  expect(m.emitir).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(button());
});

it('folha: clicar fora (no fundo) fecha com 0 chamadas; clicar dentro da folha não fecha', () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  build();
  fireEvent.click(button());
  fireEvent.click(screen.getByRole('dialog'));
  expect(sheet()).toBeTruthy();
  fireEvent.click(screen.getByRole('dialog').parentElement!);
  expect(sheet()).toBeNull();
  expect(m.emitir).not.toHaveBeenCalled();
});

it('folha (e): N=1 mostra o texto no singular e "1 confirmação"', () => {
  m.validar.mockReturnValue(validateOk([A]));
  build();
  fireEvent.click(button());
  expect(screen.getByRole('heading', { name: 'Entregar a 1 membro?' })).toBeTruthy();
  expect(screen.getByText('O membro recebe 1 certificado com a arte "arte colada". Depois de entregue, não dá para desfazer nem trocar a arte. A MetaMask vai pedir 1 confirmação.')).toBeTruthy();
});

it('folha (e2): N>=2 mostra o texto no plural com N confirmações, uma por membro', () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  build();
  fireEvent.click(button());
  expect(screen.getByText('Cada membro recebe 1 certificado com a arte "arte colada". Depois de entregue, não dá para desfazer nem trocar a arte. A MetaMask vai pedir 3 confirmações, uma por membro.')).toBeTruthy();
});

it('folha (f): o título da arte da Sessão aparece no texto', () => {
  save({ arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: true }, campos: [{ id: 'titulo', rotulo: 'Título', valor: 'Formatura 2026', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' }] });
  m.validar.mockReturnValue(validateOk([A, B]));
  build();
  fireEvent.click(button());
  expect(screen.getByText(/com a arte "Formatura 2026"\./)).toBeTruthy();
});

it('folha (g): "Tentar de novo só os que falharam (2)" abre a folha com N=2; só "Entregar agora" chama emitir, só com os 2', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  m.emitir.mockResolvedValue([]);
  build({ ...base, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }, { membro: B, status: 'falhou', erro: 'x' }, { membro: C, status: 'falhou', erro: 'y' }] });
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo só os que falharam (2)' }));
  expect(screen.getByRole('heading', { name: 'Entregar a 2 membros?' })).toBeTruthy();
  expect(screen.getByText(/A MetaMask vai pedir 2 confirmações, uma por membro\./)).toBeTruthy();
  expect(m.emitir).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
  expect(m.emitir).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo só os que falharam (2)' }));
  fireEvent.click(agree());
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(1);
  expect(m.emitir.mock.calls[0][1]).toEqual([B, C]);
});

it('folha (h): duplo clique em "Entregar agora" entrega UMA vez', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  m.emitir.mockResolvedValue([]);
  build();
  fireEvent.click(button());
  const confirm = agree();
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(1);
});

it('folha (i): role="dialog", aria-modal e nome acessível = o título', () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  build();
  fireEvent.click(button());
  const dialog = screen.getByRole('dialog', { name: 'Entregar a 3 membros?' });
  expect(dialog.getAttribute('aria-modal')).toBe('true');
});

it('folha (j): dentro da folha há exatamente 1 botão principal ("Entregar agora") e nenhum <button> cru', () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  build();
  fireEvent.click(button());
  const dialog = screen.getByRole('dialog');
  expect(dialog.querySelectorAll('.botao-principal')).toHaveLength(1);
  expect(dialog.querySelector('.botao-principal')).toBe(agree());
  expect([...dialog.querySelectorAll('button')].every((b) => b.classList.contains('botao'))).toBe(true);
  expect(screen.getByRole('button', { name: 'Voltar' }).className).not.toContain('botao-principal');
});

it('folha: se a lista mudou entre o clique e "Entregar agora", NÃO entrega e fecha a folha', async () => {
  m.validar.mockReturnValue(validateOk([A, B, C]));
  build();
  fireEvent.click(button());
  m.validar.mockReturnValue(validateOk([A, B])); // a revalidação do momento da confirmação vê outra lista
  fireEvent.click(agree());
  await resolved();
  expect(m.emitir).not.toHaveBeenCalled();
  expect(sheet()).toBeNull();
  m.validar.mockReturnValue({ validos: [A, B], erros: [{ linha: 3, texto: 'x', motivo: 'endereço inválido' }] }); // virou erro
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'outro' } });
  m.validar.mockReturnValue(validateOk([A, B]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'outro2' } });
  fireEvent.click(button());
  m.validar.mockReturnValue({ validos: [A, B], erros: [{ linha: 3, texto: 'x', motivo: 'endereço inválido' }] });
  fireEvent.click(agree());
  await resolved();
  expect(m.emitir).not.toHaveBeenCalled();
});

// ---------- conserto da revisão do PR #47 ----------
const ui = (state: typeof base, lock?: string) => <IssueScreen state={state} update={vi.fn()} lockVerification={lock} />;
const pending = (...ms: Address[]): IssuanceResult[] => ms.map((membro) => ({ membro, status: 'pendente' }));

it('conserto P1 (a): folha aberta e as linhas "pendente" chegam (outra aba): "Entregar agora" fecha a folha e emitir tem 0 chamadas', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  const { rerender } = render(ui(base));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  fireEvent.click(button());
  expect(sheet()).toBeTruthy();
  rerender(ui({ ...base, resultados: pending(A, B) }));
  expect(screen.getByText(/um envio foi interrompido/i)).toBeTruthy();
  expect(sheet()).toBeTruthy(); // a folha segue aberta: é aqui que o clique entregava em dobro
  fireEvent.click(agree());
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(0);
  expect(sheet()).toBeNull();
});

it('conserto P1 (b): folha aberta e a verificação trava a tela: "Entregar agora" fecha a folha e emitir tem 0 chamadas', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  const { rerender } = render(ui(base));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  fireEvent.click(button());
  rerender(ui(base, REASON));
  expect(sheet()).toBeTruthy();
  fireEvent.click(agree());
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(0);
  expect(sheet()).toBeNull();
});

it('conserto P1 (c): folha do "Tentar de novo" aberta e chega outra linha "pendente": "Entregar agora" não entrega', async () => {
  m.validar.mockReturnValue(validateOk([A]));
  const failedRows: IssuanceResult[] = [{ membro: A, status: 'emitido', tokenId: 0n }, { membro: B, status: 'falhou', erro: 'x' }, { membro: C, status: 'falhou', erro: 'y' }];
  const { rerender } = render(ui({ ...base, resultados: failedRows }));
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo só os que falharam (2)' }));
  expect(screen.getByRole('heading', { name: 'Entregar a 2 membros?' })).toBeTruthy();
  const D = ('0x' + 'd'.repeat(40)) as Address; // outra aba começou a entregar a outro membro: a lista dos que falharam não mudou, mas a tela travou
  rerender(ui({ ...base, resultados: [...failedRows, ...pending(D)] }));
  expect(screen.getByRole('button', { name: /Tentar de novo só os que falharam \(2\)/ })).toHaveProperty('disabled', true);
  fireEvent.click(agree());
  await resolved();
  expect(m.emitir).toHaveBeenCalledTimes(0);
  expect(sheet()).toBeNull();
});

it('conserto D1: o foco inicial da folha é "Voltar"; Enter/clique no foco fecha a folha com 0 chamadas', () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  build();
  fireEvent.click(button());
  const focused = document.activeElement as HTMLElement;
  expect(focused).toBe(screen.getByRole('button', { name: 'Voltar' }));
  expect(focused).not.toBe(agree());
  fireEvent.click(focused); // Enter num botão dispara o clique
  expect(sheet()).toBeNull();
  expect(m.emitir).not.toHaveBeenCalled();
});

it('conserto D3: dois disparos no MESMO tick (closure velha, antes de o React atualizar) chamam emitir UMA vez', async () => {
  m.validar.mockReturnValue(validateOk([A, B]));
  let end!: () => void;
  m.emitir.mockImplementation(() => new Promise((r) => { end = () => r([]); }));
  build();
  fireEvent.click(button());
  const confirm = agree();
  act(() => { confirm.click(); confirm.click(); }); // dentro do act o React só renderiza ao sair: os dois cliques usam a closure velha
  expect(m.emitir).toHaveBeenCalledTimes(1);
  await act(async () => end());
  expect(m.emitir).toHaveBeenCalledTimes(1);
});
