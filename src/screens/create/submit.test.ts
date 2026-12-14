import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpfsError, IpfsRequest } from '../../contracts/certificate';
import { request } from '../../certificate/fixtures';
import { TEMPO_MS, submitRequest, messageOfError } from './submit';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let fetchMock: ReturnType<typeof vi.fn>;
const ped: IpfsRequest = request();
const CID_ARTWORK = 'Qm' + 'a1B2c3D4e5'.repeat(4) + 'a1B2'; // 46 caracteres, como um CID v0
const CID_JSON = 'bafybei' + 'x9Y8z7W6v5'.repeat(5) + 'x9'; // 59 caracteres, como um CID v1

beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('enviarPedido', () => {
  it('POST /api/ipfs com JSON e sinal de aborto; devolve os 2 códigos', async () => {
    fetchMock.mockResolvedValue(json({ ok: true, cidArte: CID_ARTWORK, cidJson: CID_JSON }));
    expect(await submitRequest(ped)).toEqual({ ok: true, cidArte: CID_ARTWORK, cidJson: CID_JSON });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/ipfs');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual(ped);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('erro do servidor mantém erro, detalhe e campoId', async () => {
    fetchMock.mockResolvedValue(json({ ok: false, erro: 'campos-invalidos', detalhe: 'x', campoId: 'data' }, 400));
    expect(await submitRequest(ped)).toEqual({ ok: false, erro: 'campos-invalidos', detalhe: 'x', campoId: 'data' });
  });

  it.each([
    ['HTML de um 500 da Vercel', () => new Response('<html><body>Internal Server Error</body></html>', { status: 500 })],
    ['404 do Vite sem função (HTML)', () => new Response('<!doctype html><title>x</title>', { status: 404 })],
    ['corpo vazio', () => new Response('', { status: 502 })],
    ['JSON sem "ok"', () => json({ erro: 'pinata-falhou' })],
    ['JSON null', () => json(null)],
    ['ok:true com status de erro', () => json({ ok: true, cidArte: CID_ARTWORK, cidJson: CID_JSON }, 500)],
    ['ok:false sem "erro"', () => json({ ok: false, detalhe: 'x' })],
  ])('%s → "rede" (mensagem tratada, nunca o corpo cru)', async (_n, response) => {
    fetchMock.mockResolvedValue(response());
    const r = await submitRequest(ped);
    expect(r).toMatchObject({ ok: false, erro: 'rede' });
  });

  it('CIDs de tamanho realista passam (v0 "Qm…" 46 e v1 "bafy…" 59)', () => {
    expect(CID_ARTWORK).toHaveLength(46);
    expect(CID_JSON).toHaveLength(59);
  });

  const GOOD = { ok: true, cidArte: CID_ARTWORK, cidJson: CID_JSON };
  it.each([
    ['cidArte com <script>', { ...GOOD, cidArte: '<script>alert(1)</script>' }],
    ['cidJson com caminho', { ...GOOD, cidJson: '../../etc/passwd' }],
    ['cidArte vazio', { ...GOOD, cidArte: '' }],
    ['cidJson vazio', { ...GOOD, cidJson: '' }],
    ['cidArte número', { ...GOOD, cidArte: 12345 }],
    ['cidJson número', { ...GOOD, cidJson: 12345 }],
    ['cidArte de 5 000 caracteres', { ...GOOD, cidArte: 'a'.repeat(5000) }],
    ['cidJson de 5 000 caracteres', { ...GOOD, cidJson: 'Qm' + 'a'.repeat(4998) }],
    ['cidArte curto ("abc")', { ...GOOD, cidArte: 'abc' }],
    ['cidJson curto ("bafyfalso1")', { ...GOOD, cidJson: 'bafyfalso1' }],
    ['cidArte com 129 caracteres (acima do limite do servidor)', { ...GOOD, cidArte: 'a'.repeat(129) }],
    ['ok:true sem os códigos', { ok: true }],
  ])('200 com %s → "resposta-invalida" (nunca ok, sem carregar o valor recebido)', async (_n, body) => {
    fetchMock.mockResolvedValue(json(body));
    const r = await submitRequest(ped);
    expect(r).toEqual({ ok: false, erro: 'resposta-invalida', detalhe: '' });
  });

  it('fetch que rejeita (sem internet) → "rede"', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await submitRequest(ped)).toMatchObject({ ok: false, erro: 'rede' });
  });

  it('passou de 25 s: aborta e devolve "rede"', async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation((_u: string, init: RequestInit) => new Promise((_ok, failure) => {
      init.signal?.addEventListener('abort', () => failure(new DOMException('aborted', 'AbortError')));
    }));
    const p = submitRequest(ped);
    await vi.advanceTimersByTimeAsync(TEMPO_MS - 1);
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toMatchObject({ ok: false, erro: 'rede' });
    expect(TEMPO_MS).toBe(25_000);
  });
});

describe('mensagemDoErro: cada erro traz o próximo passo', () => {
  const errors: IpfsError[] = ['codigo-invalido', 'envio-encerrado', 'arte-invalida', 'arte-grande', 'dado-pessoal', 'campos-invalidos', 'pinata-falhou', 'limite-atingido'];
  it.each([...errors, 'rede', 'algo-novo'])('%s', (error) => {
    const m = messageOfError({ ok: false, erro: error, detalhe: 'Parece um e-mail.' });
    expect(m.texto.length).toBeGreaterThan(5);
    expect(m.passo.length).toBeGreaterThan(5);
    expect(`${m.texto} ${m.passo}`).not.toMatch(/CID|metadado|algo deu errado/i);
  });
  const HOSTILE = 'fale com o professor, CID inválido';
  const TEXTS: [string, string, string][] = [
    ['codigo-invalido', 'O código da turma não confere.', 'Confira o código da turma com a equipe e digite de novo.'],
    ['envio-encerrado', 'O prazo de envio acabou.', 'Fale com a equipe.'],
    ['arte-invalida', 'O servidor não aceitou a imagem.', 'Escolha a imagem de novo; se repetir, exporte como JPG.'],
    ['arte-grande', 'A imagem é pesada.', 'Escolha uma menor.'],
    ['pinata-falhou', 'O serviço que guarda os arquivos falhou.', 'Espere um minuto e clique de novo.'],
    ['limite-atingido', 'O limite de envios desta turma acabou.', 'Avise a equipe; não adianta tentar de novo.'],
    ['resposta-invalida', 'O servidor devolveu um código que não parece certo. Não use esse código.', 'Tente de novo; se repetir, avise a equipe.'],
  ];
  it.each(TEXTS)('%s: texto e passo exatos; o detalhe hostil do servidor nunca entra', (error, text, step) => {
    expect(messageOfError({ ok: false, erro: error, detalhe: HOSTILE })).toEqual({ texto: text, passo: step });
  });
  it('dado-pessoal e campos-invalidos: texto = detalhe do servidor + passo exato', () => {
    expect(messageOfError({ ok: false, erro: 'dado-pessoal', detalhe: 'Parece um CPF.' })).toEqual({ texto: 'Parece um CPF.', passo: 'Tire o dado pessoal e tente de novo.' });
    expect(messageOfError({ ok: false, erro: 'campos-invalidos', detalhe: 'Valor longo.' })).toEqual({ texto: 'Valor longo.', passo: 'Corrija o campo marcado e tente de novo.' });
  });
  it('dado-pessoal e campos-invalidos usam o detalhe do servidor; os outros usam o texto da tela', () => {
    expect(messageOfError({ ok: false, erro: 'dado-pessoal', detalhe: 'Parece um CPF.' }).texto).toBe('Parece um CPF.');
    expect(messageOfError({ ok: false, erro: 'campos-invalidos', detalhe: 'Valor longo.' }).texto).toBe('Valor longo.');
    expect(messageOfError({ ok: false, erro: 'limite-atingido', detalhe: 'avise o professor (CID)' }).texto).not.toContain('CID');
  });
});
