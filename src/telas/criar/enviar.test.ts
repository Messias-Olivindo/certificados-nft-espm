import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ErroIpfs, PedidoIpfs } from '../../contracts/certificado';
import { pedido } from '../../certificado/fixtures';
import { TEMPO_MS, enviarPedido, mensagemDoErro } from './enviar';

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
let fetchMock: ReturnType<typeof vi.fn>;
const ped: PedidoIpfs = pedido();

beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('enviarPedido', () => {
  it('POST /api/ipfs com JSON e sinal de aborto; devolve os 2 códigos', async () => {
    fetchMock.mockResolvedValue(json({ ok: true, cidArte: 'bafyA', cidJson: 'bafyB' }));
    expect(await enviarPedido(ped)).toEqual({ ok: true, cidArte: 'bafyA', cidJson: 'bafyB' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/ipfs');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual(ped);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('erro do servidor mantém erro, detalhe e campoId', async () => {
    fetchMock.mockResolvedValue(json({ ok: false, erro: 'campos-invalidos', detalhe: 'x', campoId: 'data' }, 400));
    expect(await enviarPedido(ped)).toEqual({ ok: false, erro: 'campos-invalidos', detalhe: 'x', campoId: 'data' });
  });

  it.each([
    ['HTML de um 500 da Vercel', () => new Response('<html><body>Internal Server Error</body></html>', { status: 500 })],
    ['404 do Vite sem função (HTML)', () => new Response('<!doctype html><title>x</title>', { status: 404 })],
    ['corpo vazio', () => new Response('', { status: 502 })],
    ['JSON sem "ok"', () => json({ erro: 'pinata-falhou' })],
    ['JSON null', () => json(null)],
    ['ok:true sem os códigos', () => json({ ok: true })],
    ['ok:true com status de erro', () => json({ ok: true, cidArte: 'a', cidJson: 'b' }, 500)],
    ['ok:false sem "erro"', () => json({ ok: false, detalhe: 'x' })],
  ])('%s → "rede" (mensagem tratada, nunca o corpo cru)', async (_n, resposta) => {
    fetchMock.mockResolvedValue(resposta());
    const r = await enviarPedido(ped);
    expect(r).toMatchObject({ ok: false, erro: 'rede' });
  });

  it('fetch que rejeita (sem internet) → "rede"', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await enviarPedido(ped)).toMatchObject({ ok: false, erro: 'rede' });
  });

  it('passou de 25 s: aborta e devolve "rede"', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_u: string, init: RequestInit) => new Promise((_ok, falha) => {
      init.signal?.addEventListener('abort', () => falha(new DOMException('aborted', 'AbortError')));
    }));
    const p = enviarPedido(ped);
    await vi.advanceTimersByTimeAsync(TEMPO_MS - 1);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toMatchObject({ ok: false, erro: 'rede' });
    expect(TEMPO_MS).toBe(25_000);
  });
});

describe('mensagemDoErro: cada erro traz o próximo passo', () => {
  const erros: ErroIpfs[] = ['codigo-invalido', 'envio-encerrado', 'arte-invalida', 'arte-grande', 'dado-pessoal', 'campos-invalidos', 'pinata-falhou', 'limite-atingido'];
  it.each([...erros, 'rede', 'algo-novo'])('%s', (erro) => {
    const m = mensagemDoErro({ ok: false, erro, detalhe: 'Parece um e-mail.' });
    expect(m.texto.length).toBeGreaterThan(5);
    expect(m.passo.length).toBeGreaterThan(5);
    expect(`${m.texto} ${m.passo}`).not.toMatch(/CID|metadado|algo deu errado/i);
  });
  it('dado-pessoal e campos-invalidos usam o detalhe do servidor; os outros usam o texto da tela', () => {
    expect(mensagemDoErro({ ok: false, erro: 'dado-pessoal', detalhe: 'Parece um CPF.' }).texto).toBe('Parece um CPF.');
    expect(mensagemDoErro({ ok: false, erro: 'campos-invalidos', detalhe: 'Valor longo.' }).texto).toBe('Valor longo.');
    expect(mensagemDoErro({ ok: false, erro: 'limite-atingido', detalhe: 'avise o professor (CID)' }).texto).not.toContain('CID');
  });
});
