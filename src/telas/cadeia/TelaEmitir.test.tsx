import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';

const m = vi.hoisted(() => ({ emitir: vi.fn(), validar: vi.fn(), estimar: vi.fn() }));
vi.mock('../../cadeia', () => ({
  cadeia: { emitir: m.emitir, validarEnderecos: m.validar, estimar: m.estimar, linkExplorador: (a: string, t: string) => `https://x/${t}/${a}` },
}));
import { TelaEmitir } from './TelaEmitir';

const [A, B, C] = ['0x' + 'a'.repeat(40), '0x' + 'b'.repeat(40), '0x' + 'c'.repeat(40)] as Endereco[];
const CONTRATO = ('0x' + '1'.repeat(40)) as Endereco;
const validarOk = (ms: Endereco[]) => ({ validos: ms, erros: [] });
const CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const OUTRO_CID = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';
const base = { contrato: CONTRATO, cidJson: CID, resultados: [] as ResultadoEmissao[] };

// Faz o papel do Assistente: guarda o estado e pode desmontar/remontar a tela sem perdê-lo.
function Pai({ inicial, mostrar, spy, trava }: { inicial: typeof base; mostrar: boolean; spy: (p: unknown) => void; trava?: string }) {
  const [estado, setEstado] = useState(inicial);
  const atualizar = (p: Partial<typeof base>) => { spy(p); setEstado((e) => ({ ...e, ...p })); };
  return mostrar ? <TelaEmitir estado={estado} atualizar={atualizar} travaConferencia={trava} /> : null;
}
function montar(estado = base, trava?: string) {
  const atualizar = vi.fn();
  const r = render(<Pai inicial={estado} mostrar spy={atualizar} trava={trava} />);
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  return Object.assign(atualizar, { mostrar: (v: boolean) => r.rerender(<Pai inicial={estado} mostrar={v} spy={atualizar} trava={trava} />) });
}
const botao = () => screen.getByRole('button', { name: /^Entreg(ar|ando)/ }) as HTMLButtonElement;
const resolvido = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };

beforeEach(() => {
  m.emitir.mockReset(); m.validar.mockReset(); m.estimar.mockReset(); localStorage.clear();
  m.estimar.mockResolvedValue({ custoWei: 0n, faltaWei: 0n }); // sem isto o aviso de saldo (item 4b) leria `undefined` do mock
});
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
  cleanup();
  montar({ ...base, cidJson: undefined as unknown as string });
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

const campoCid = () => screen.getByLabelText('CID do JSON deste lote') as HTMLInputElement;

it('D4: CID "abc" na Sessão é recusado (Emitir desabilitado, mensagem manda ao painel)', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar({ ...base, cidJson: 'abc' });
  expect(screen.getByText(/formato inválido/).textContent).toContain('Já tenho os códigos (CID)');
  expect(botao().disabled).toBe(true);
});

it('item 1: CID da Sessão vazio avisa e manda ao painel; Emitir desabilitado', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar({ ...base, cidJson: undefined as unknown as string });
  expect(screen.getByText(/Ainda não há código do JSON/).textContent).toContain('Já tenho os códigos (CID)');
  expect(botao().disabled).toBe(true);
});

it('D4: o campo do CID é só leitura e mostra o da Sessão; digitar outro CID NÃO muda o que é emitido', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockResolvedValue([{ membro: A, status: 'emitido' }]);
  montar();
  expect(campoCid().readOnly).toBe(true);
  expect(campoCid().value).toBe(CID);
  fireEvent.change(campoCid(), { target: { value: OUTRO_CID } });
  expect(campoCid().value).toBe(CID); // o React reverte: o valor controlado é o da Sessão
  expect(screen.getByText(`ipfs://${CID}`)).toBeTruthy();
  fireEvent.click(botao());
  await resolvido();
  expect(m.emitir.mock.calls[0][2]).toBe(`ipfs://${CID}`);
});

it('item 1: a caixa "Confirmo que abri esse CID" não existe, com CID igual, outro CID digitado ou inválido', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  fireEvent.change(campoCid(), { target: { value: OUTRO_CID } });
  expect(screen.queryByLabelText(/Confirmo que abri/)).toBeNull();
  expect(screen.queryByText(/não foi conferido nos gateways/)).toBeNull();
  cleanup();
  montar({ ...base, cidJson: 'abc' });
  expect(screen.queryByLabelText(/Confirmo que abri/)).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
});

// ---------- T-10 ----------
const MOTIVO = 'Conferindo os códigos no IPFS…';

it('item 1: com travaConferencia o botão fica desabilitado, o motivo aparece ao lado e emitir nunca é chamado', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar(base, MOTIVO);
  expect(botao().disabled).toBe(true);
  const motivo = screen.getByText(MOTIVO);
  expect(botao().getAttribute('aria-describedby')).toBe(motivo.id);
  expect(botao().parentElement).toBe(motivo.parentElement); // ao lado do botão
  fireEvent.click(botao());
  expect(m.emitir).not.toHaveBeenCalled();
});

it('item 1: sem travaConferencia o mesmo cenário libera (a trava vem só da prop)', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  expect(botao().disabled).toBe(false);
  expect(screen.queryByText(MOTIVO)).toBeNull();
});

it('item 1: a trava também bloqueia "Tentar de novo só os que falharam"', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar({ ...base, resultados: [{ membro: A, status: 'falhou', erro: 'recusado' }] }, MOTIVO);
  const retry = screen.getByRole('button', { name: /Tentar de novo só os que falharam/ }) as HTMLButtonElement;
  expect(retry.disabled).toBe(true);
  fireEvent.click(retry);
  expect(m.emitir).not.toHaveBeenCalled();
});

it('item 1: a trava que chega no meio (conferindo → libera) destrava sem remontar', () => {
  m.validar.mockReturnValue(validarOk([A]));
  const { rerender } = render(<TelaEmitir estado={base} atualizar={vi.fn()} travaConferencia={MOTIVO} />);
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'x' } });
  expect(botao().disabled).toBe(true);
  rerender(<TelaEmitir estado={base} atualizar={vi.fn()} travaConferencia={undefined} />);
  expect(botao().disabled).toBe(false);
});

it('item 4: o campo do CID do JSON tem o "o que é isso? (CID)" e ele abre o texto', () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  const resumo = screen.getByText(/o que é isso\?/);
  expect(resumo.textContent).toContain('(CID)');
  fireEvent.click(resumo);
  expect((resumo.closest('details') as HTMLDetailsElement).open).toBe(true);
  expect(screen.getByText(/endereço de um arquivo guardado na internet/)).toBeTruthy();
});

it('item 7: o principal é "Entregar aos membros" com a contagem; o "tentar de novo" é secundário; só 1 principal', () => {
  m.validar.mockReturnValue(validarOk([]));
  const { container } = render(<TelaEmitir estado={{ ...base, resultados: [{ membro: A, status: 'falhou', erro: 'x' }] }} atualizar={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Entregar aos membros' }).className).toContain('botao-principal');
  m.validar.mockReturnValue(validarOk([A, B, C]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'qualquer' } });
  expect(screen.getByRole('button', { name: 'Entregar a 3 membros' })).toBeTruthy();
  m.validar.mockReturnValue(validarOk([A]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'outro' } });
  expect(screen.getByRole('button', { name: 'Entregar a 1 membro' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Tentar de novo só os que falharam/ }).className).not.toContain('botao-principal');
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
  expect([...container.querySelectorAll('button')].every((b) => b.classList.contains('botao'))).toBe(true); // nenhum <button> cru: todos vêm do Botao
});

it('item 7: recusa na MetaMask → "Próximo passo" manda clicar de novo', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockRejectedValue(Object.assign(new Error('User rejected the request.'), { code: 4001 }));
  montar();
  fireEvent.click(botao());
  await resolvido();
  const alerta = screen.getByText(/Você recusou o pedido na MetaMask/).closest('[role=alert]')!;
  expect(alerta.textContent).toMatch(/Próximo passo: clique de novo em "Tentar de novo só os que falharam"/);
});

it('item 7: erro de rede → "Próximo passo" manda conferir a internet', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockRejectedValue(new TypeError('Failed to fetch'));
  montar();
  fireEvent.click(botao());
  await resolvido();
  expect(screen.getByText(/Não consegui falar com a rede/).closest('[role=alert]')!.textContent).toMatch(/Próximo passo: confira a sua internet/);
});

it('item 7: saldo insuficiente → mostra quanto falta (estimar) e o link do faucet', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockRejectedValue(Object.assign(new Error('insufficient funds for gas * price + value'), { name: 'InsufficientFundsError' }));
  m.estimar.mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n });
  montar();
  fireEvent.click(botao());
  await waitFor(() => expect(screen.getByText(/ficou sem SepoliaETH/)).toBeTruthy());
  const alerta = screen.getByText(/ficou sem SepoliaETH/).closest('[role=alert]') as HTMLElement;
  expect(m.estimar).toHaveBeenCalledWith({ emitir: 1 });
  expect(alerta.textContent).toContain('0.002 ETH');
  const faucet = alerta.querySelector('a') as HTMLAnchorElement;
  expect(faucet.getAttribute('href')).toMatch(/faucet/);
  expect(faucet.getAttribute('rel')).toBe('noopener noreferrer');
});

it('item 7: saldo insuficiente e a cadeia não consegue estimar: o aviso e o faucet aparecem mesmo assim', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockRejectedValue(new Error('insufficient funds'));
  m.estimar.mockRejectedValue(new Error('rpc fora'));
  montar();
  fireEvent.click(botao());
  await waitFor(() => expect(screen.getByText(/ficou sem SepoliaETH/)).toBeTruthy());
  expect(screen.getByRole('link', { name: 'faucet' })).toBeTruthy();
});

// ---------- T-10 volta 1, item 4 (b, c): saldo na Emitir ----------
const FALTA = { custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n };

it('4b: falta saldo para o lote → aviso com "0.002 ETH", o N de membros e o link do faucet; o botão NÃO trava', async () => {
  m.validar.mockReturnValue(validarOk([A, B]));
  m.estimar.mockResolvedValue(FALTA);
  montar();
  const aviso = (await screen.findByText(/Faltam 0\.002 ETH na sua carteira para entregar a 2 membros/)).closest('[role=alert]') as HTMLElement;
  expect(m.estimar).toHaveBeenCalledWith({ emitir: 2 });
  const faucet = aviso.querySelector('a') as HTMLAnchorElement;
  expect(faucet.getAttribute('href')).toMatch(/faucet/);
  expect(faucet.getAttribute('rel')).toBe('noopener noreferrer');
  expect(botao().disabled).toBe(false);
});

it('4b: faltaWei 0 (inclui saldo = custo) → sem aviso; estimar que rejeita ou devolve undefined → sem aviso e sem erro', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  await resolvido();
  expect(m.estimar).toHaveBeenCalledWith({ emitir: 1 });
  expect(screen.queryByText(/Faltam/)).toBeNull();
  cleanup();
  m.estimar.mockRejectedValue(new Error('rpc fora'));
  montar();
  await resolvido();
  expect(screen.queryByText(/Faltam/)).toBeNull();
  expect(botao().disabled).toBe(false);
  cleanup();
  m.estimar.mockReset(); // o mock devolve undefined
  montar();
  await resolvido();
  expect(screen.queryByText(/Faltam/)).toBeNull();
});

it('4b: com erro de linha ou sem endereço não estima; resposta atrasada de uma lista antiga é descartada', async () => {
  m.validar.mockReturnValue({ validos: [A], erros: [{ linha: 2, texto: 'x', motivo: 'endereço inválido' }] });
  montar();
  await resolvido();
  expect(m.estimar).not.toHaveBeenCalled();
  cleanup();
  let respostaAntiga!: (c: typeof FALTA) => void;
  m.estimar.mockImplementationOnce(() => new Promise((r) => { respostaAntiga = r; })).mockResolvedValue({ custoWei: 0n, faltaWei: 0n });
  m.validar.mockReturnValue(validarOk([A]));
  montar();
  m.validar.mockReturnValue(validarOk([A, B]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'duas' } });
  await resolvido();
  await act(async () => respostaAntiga(FALTA)); // chega depois: era para 1 membro
  expect(screen.queryByText(/Faltam/)).toBeNull();
});

it('4b: linha que falhou com "Saldo insuficiente" → depois do envio aparece o aviso de saldo com o faucet', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockResolvedValue([{ membro: A, status: 'falhou', erro: 'Saldo insuficiente na carteira. Pegue ETH de teste no faucet: https://x/faucet' }]);
  m.estimar.mockResolvedValue(FALTA);
  montar();
  fireEvent.click(botao());
  const aviso = (await screen.findByText(/ficou sem SepoliaETH/)).closest('[role=alert]') as HTMLElement;
  expect(aviso.textContent).toContain('0.002 ETH');
  expect(aviso.querySelector('a')!.getAttribute('href')).toMatch(/faucet/);
});

it('4c (B4): o saldo acaba no meio do lote de 3 → estima só os 2 que falharam, não os 3', async () => {
  m.validar.mockReturnValue(validarOk([A, B, C]));
  m.emitir.mockImplementation(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    throw Object.assign(new Error('insufficient funds'), { name: 'InsufficientFundsError' });
  });
  m.estimar.mockResolvedValue({ custoWei: 3n, faltaWei: 2_000_000_000_000_000n });
  montar();
  fireEvent.click(botao());
  await waitFor(() => expect(screen.getByText(/ficou sem SepoliaETH/)).toBeTruthy());
  expect(m.estimar).toHaveBeenLastCalledWith({ emitir: 2 });
});

// ---------- T-10 volta 1, item 5 ----------
it('5c: linhas com erro cru da cadeia aparecem em português com próximo passo; o texto cru NÃO aparece', async () => {
  m.validar.mockReturnValue(validarOk([A, B, C]));
  m.emitir.mockResolvedValue([
    { membro: A, status: 'falhou', erro: 'a simulação recusou: execution reverted' },
    { membro: B, status: 'falhou', erro: 'a simulação recusou: OwnableUnauthorizedAccount' },
    { membro: C, status: 'falhou', erro: 'Saldo insuficiente na carteira. Pegue ETH de teste no faucet: https://x.example/faucet' },
  ]);
  montar();
  fireEvent.click(botao());
  const tabela = (await screen.findByRole('table')).textContent!;
  expect(tabela).toContain('o contrato recusou sem dizer o motivo');
  expect(tabela).toContain('confira se a carteira conectada é a que publicou o contrato');
  expect(tabela).toContain('a carteira conectada não é a dona deste contrato');
  expect(tabela).toContain('sem SepoliaETH suficiente para pagar a taxa');
  expect(tabela).not.toMatch(/reverted|OwnableUnauthorizedAccount|https:\/\/x\.example/);
});

it('5a: MetaMask em outra rede ao entregar → mensagem com o nome da rede e próximo passo (não "erro" genérico)', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockRejectedValue(new Error('A MetaMask está em outra rede. Este site só funciona na Sepolia: aceite a troca de rede na MetaMask e clique em conectar de novo.'));
  montar();
  fireEvent.click(botao());
  const alerta = (await screen.findByText(/A MetaMask está em outra rede\. Este site só funciona na Sepolia\./)).closest('[role=alert]')!;
  expect(alerta.textContent).toMatch(/Próximo passo: abra a MetaMask, escolha a rede Sepolia e clique de novo em "Tentar de novo só os que falharam"/);
  expect(screen.queryByText(/O envio parou por um erro/)).toBeNull();
});

// ---------- T-10 volta 1, item 6: re-entrega que falha não rebaixa "emitido" ----------
it('6: lote [A,B] emitido; entregar de novo e a re-entrega falha (rede) → A e B continuam "emitido ✓" e o estado nunca vê "falhou" para eles', async () => {
  m.validar.mockReturnValue(validarOk([A, B]));
  m.emitir.mockResolvedValueOnce([{ membro: A, status: 'emitido', tokenId: 0n, txHash: '0xa' }, { membro: B, status: 'emitido', tokenId: 1n, txHash: '0xb' }]);
  const atualizar = montar();
  fireEvent.click(botao());
  await resolvido();
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  const antes = atualizar.mock.calls.length;
  m.emitir.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  fireEvent.click(botao());
  await resolvido();
  expect(m.emitir).toHaveBeenCalledTimes(2);
  const depois = atualizar.mock.calls.slice(antes).map((c) => c[0].resultados as ResultadoEmissao[]);
  expect(depois.length).toBeGreaterThan(0);
  for (const rs of depois) expect(rs.filter((r) => [A, B].includes(r.membro)).every((r) => r.status === 'emitido')).toBe(true);
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  expect(screen.queryByText(/falhou/)).toBeNull();
});

it('6: re-entrega devolvendo "falhou" para A e B também não os rebaixa; um membro NOVO C que falha aparece "falhou" sem afetar A e B', async () => {
  m.validar.mockReturnValue(validarOk([A, B]));
  m.emitir.mockResolvedValueOnce([{ membro: A, status: 'emitido', tokenId: 0n }, { membro: B, status: 'emitido', tokenId: 1n }]);
  montar();
  fireEvent.click(botao());
  await resolvido();
  m.emitir.mockResolvedValueOnce([{ membro: A, status: 'falhou', erro: 'sem saldo' }, { membro: B, status: 'falhou', erro: 'sem saldo' }]);
  fireEvent.click(botao());
  await resolvido();
  expect(screen.getAllByText(/emitido ✓/)).toHaveLength(2);
  expect(screen.queryByText(/falhou/)).toBeNull();
  m.validar.mockReturnValue(validarOk([A, B, C]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'com C' } });
  m.emitir.mockResolvedValueOnce([{ membro: C, status: 'falhou', erro: 'recusado' }]);
  fireEvent.click(botao());
  await resolvido();
  const linhas = screen.getAllByRole('row').slice(1).map((tr) => tr.textContent!);
  expect(linhas).toHaveLength(3);
  expect(linhas[0]).toContain('emitido ✓');
  expect(linhas[1]).toContain('emitido ✓');
  expect(linhas[2]).toContain('falhou: recusado');
});

// ---------- T-10 volta 2 ----------
const pulado = (membro: Endereco): ResultadoEmissao => ({ membro, status: 'pulado-ja-tem' });
const emitidos = (p: ReturnType<typeof montar>) => (p.mock.calls.at(-1)![0].resultados as ResultadoEmissao[]).filter((r) => r.status === 'emitido');

it('item 1: re-entregar A e B (a cadeia devolve "pulado") mantém os 2 emitidos, com tokenId e txHash', async () => {
  m.validar.mockReturnValue(validarOk([A, B]));
  m.emitir.mockImplementationOnce(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => {
    prog({ membro: ms[0], status: 'emitido', tokenId: 0n, txHash: '0xa' });
    prog({ membro: ms[1], status: 'emitido', tokenId: 1n, txHash: '0xb' });
    return [];
  });
  const atualizar = montar();
  fireEvent.click(botao());
  await resolvido();
  expect(emitidos(atualizar)).toHaveLength(2);
  m.emitir.mockImplementationOnce(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => { ms.forEach((x) => prog(pulado(x))); return ms.map(pulado); });
  fireEvent.click(botao());
  await resolvido();
  const ultimo = atualizar.mock.calls.at(-1)![0].resultados as ResultadoEmissao[];
  expect(ultimo.map((r) => r.status)).toEqual(['emitido', 'emitido']); // o card do início conta só "emitido"
  expect(ultimo.map((r) => [r.tokenId, r.txHash])).toEqual([[0n, '0xa'], [1n, '0xb']]);
});

it('item 2: entregar A,B e depois só C: a Sessão guarda os 3 (a entrega mescla, não substitui)', async () => {
  m.emitir.mockImplementation(async (_c, ms: Endereco[], _u, prog: (r: ResultadoEmissao) => void) => {
    ms.forEach((x, i) => prog({ membro: x, status: 'emitido', tokenId: BigInt(i), txHash: `0x${i}` }));
    return [];
  });
  m.validar.mockReturnValue(validarOk([A, B]));
  const atualizar = montar();
  fireEvent.click(botao());
  await resolvido();
  expect(emitidos(atualizar)).toHaveLength(2);
  m.validar.mockReturnValue(validarOk([C]));
  fireEvent.change(screen.getByLabelText(/Endereços/), { target: { value: 'so c' } });
  fireEvent.click(botao());
  await resolvido();
  const ultimo = atualizar.mock.calls.at(-1)![0].resultados as ResultadoEmissao[];
  expect(emitidos(atualizar)).toHaveLength(3);
  expect(ultimo.map((r) => r.membro).sort()).toEqual([A, B, C].sort());
});

it('item 3: erro cru que não é reconhecido aparece em português; o cru só dentro de um <details> fechado', async () => {
  m.validar.mockReturnValue(validarOk([A]));
  m.emitir.mockResolvedValue([{ membro: A, status: 'falhou', erro: 'An internal error was received.' }]);
  montar();
  fireEvent.click(botao());
  const tabela = await screen.findByRole('table');
  expect(tabela.textContent).toContain('o envio para esta carteira falhou. Próximo passo: tente de novo só os que falharam.');
  const det = tabela.querySelector('details') as HTMLDetailsElement;
  expect(det.open).toBe(false);
  expect(det.textContent).toContain('An internal error was received.');
  expect(tabela.textContent!.replace(det.textContent!, '')).not.toContain('An internal error');
});
