// @vitest-environment node
// Pinata SEMPRE simulado (fetch trocado): nenhum teste chama a rede de verdade.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { IpfsResponse } from '../src/contracts/certificate';
import { GET, POST } from './ipfs';
import { LIMITS, buildSvg } from '../src/certificate/index';
import { GIF, JPEG_1X1, PNG_1X1, field, request } from '../src/certificate/fixtures';

// montarSvg verdadeiro, com uma chave para forçá-lo a lançar (prova de que a função nunca deixa a exceção vazar).
const svgLanca = vi.hoisted(() => ({ ligado: false }));
vi.mock('../src/certificate/svg.ts', async (original) => {
  const m = await original<typeof import('../src/certificate/svg.ts')>();
  return { ...m, buildSvg: (...a: Parameters<typeof m.buildSvg>) => {
    if (svgLanca.ligado) throw new Error('A arte não é um PNG ou JPG válido (base64 inválido).');
    return m.buildSvg(...a);
  } };
});

const JWT = 'fake-jwt-pinata-eyFAKE';
const CODE = 'fake-codigo-turma-123';
const PINATA = 'https://api.pinata.cloud/pinning/pinFileToIPFS';

type Chamada = { url: string; init: RequestInit };
let calls: Chamada[];
let responsesPinata: (() => Response | Promise<Response>)[];
let consoles: MockInstance[];

const ok = (cid: string) => () => new Response(JSON.stringify({ IpfsHash: cid, PinSize: 1, Timestamp: 'x' }), { status: 200 });

beforeEach(() => {
  svgLanca.ligado = false;
  calls = [];
  responsesPinata = [ok('bafyarte111'), ok('bafyjson222')];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const proxima = responsesPinata.shift();
    if (!proxima) throw new Error('chamada a mais ao Pinata');
    return proxima();
  }));
  vi.stubEnv('CODIGO_TURMA', CODE);
  vi.stubEnv('PINATA_JWT', JWT);
  vi.stubEnv('ATE', '2026-12-14');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T12:00:00-03:00'));
  consoles = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((m) => vi.spyOn(console, m));
});

afterEach(() => {
  for (const c of consoles) expect(c).not.toHaveBeenCalled(); // item 7/8: nenhum log em nenhum caminho
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Toda resposta passa por aqui: confere cabeçalhos e que JWT/código nunca voltam.
async function submit(body: unknown, raw = false) {
  const res = await POST(new Request('https://site/api/ipfs', { method: 'POST', body: raw ? (body as string) : JSON.stringify(body) }));
  const text = await res.text();
  expect(res.headers.get('content-type')).toBe('application/json');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(text).not.toContain(JWT);
  expect(text).not.toContain(CODE);
  return { status: res.status, corpo: JSON.parse(text) as IpfsResponse };
}

async function refusal(body: unknown, status: number, error: string, raw = false) {
  const r = await submit(body, raw);
  expect(r).toMatchObject({ status, corpo: { ok: false, erro: error } });
  if (!r.corpo.ok) expect(r.corpo.detalhe.length).toBeGreaterThan(5);
  return r.corpo;
}

const file = async (c: Chamada) => (c.init.body as FormData).get('file') as File;

describe('caminho feliz (item 6/8)', () => {
  it('sobe o SVG refeito e o JSON, públicos, pelo endpoint legado, e devolve os 2 CIDs', async () => {
    const p = { ...request({ fundo: { tipo: 'arte', base64: PNG_1X1 } }), svg: '<svg><script>alert(1)</script></svg>' };
    const r = await submit(p);
    expect(r).toEqual({ status: 200, corpo: { ok: true, cidArte: 'bafyarte111', cidJson: 'bafyjson222' } });

    expect(calls.map((c) => c.url)).toEqual([PINATA, PINATA]);
    for (const c of calls) {
      expect(c.init.method).toBe('POST');
      expect((c.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${JWT}`);
      const form = c.init.body as FormData;
      expect(JSON.parse(form.get('pinataOptions') as string)).toEqual({ cidVersion: 1 });
      expect(form.has('network')).toBe(false);
    }

    const svg = await file(calls[0]);
    expect([svg.name, svg.type]).toEqual(['certificado.svg', 'image/svg+xml']);
    expect(await svg.text()).toBe(buildSvg(p.fundo, p.campos)); // refeito pelo servidor
    expect(await svg.text()).not.toContain('<script');

    const json = await file(calls[1]);
    expect([json.name, json.type]).toEqual(['certificado.json', 'application/json']);
    const meta = JSON.parse(await json.text());
    expect(meta.image).toBe('ipfs://bafyarte111');
    expect(meta.attributes.at(-1)).toEqual({ trait_type: 'Transferível', value: 'não' });
    expect(meta.attributes).toHaveLength(4);
  });

  it('modelo pronto também sobe; mime falso no pedido é ignorado (mime vem dos bytes)', async () => {
    expect((await submit(request())).status).toBe(200);
    calls = [];
    responsesPinata = [ok('bafyarte111'), ok('bafyjson222')];
    expect((await submit(request({ fundo: { tipo: 'arte', base64: PNG_1X1, mime: 'image/gif" onload="x' } as never }))).status).toBe(200);
    const svg = await (await file(calls[0])).text();
    expect(svg).toContain(`href="data:image/png;base64,${PNG_1X1}"`);
    expect(svg).not.toContain('onload');
  });

  it('GET → 405', async () => {
    const res = await GET();
    expect(res.status).toBe(405);
    expect(await res.json()).toMatchObject({ ok: false, erro: 'campos-invalidos' });
  });
});

describe('codigo-invalido → 401, sem chamar o Pinata', () => {
  it.each([
    ['errado', { ...request(), codigoTurma: 'fake-codigo-turma-124' }],
    ['vazio', { ...request(), codigoTurma: '' }],
    ['tamanho diferente', { ...request(), codigoTurma: 'x' }],
    ['ausente', { ...request(), codigoTurma: undefined }],
    ['número', { ...request(), codigoTurma: 123 }],
  ])('código %s', async (_, body) => {
    await refusal(body, 401, 'codigo-invalido');
    expect(calls).toEqual([]);
  });

  it.each([['ausente', undefined], ['vazio', '']])('CODIGO_TURMA %s: nenhum código passa, nem vazio', async (_, value) => {
    vi.stubEnv('CODIGO_TURMA', value);
    await refusal(request(), 401, 'codigo-invalido');
    await refusal({ ...request(), codigoTurma: '' }, 401, 'codigo-invalido');
    expect(calls).toEqual([]);
  });

  // T07-44 (T-12 f): sem CODIGO_TURMA e sem codigoTurma no corpo, "nada" não pode ser igual a "nada".
  it.each([['ausente', undefined], ['vazio', '']])('CODIGO_TURMA %s e corpo SEM codigoTurma → 401', async (_, value) => {
    vi.stubEnv('CODIGO_TURMA', value);
    await refusal({ ...request(), codigoTurma: undefined }, 401, 'codigo-invalido');
    await refusal('{}', 401, 'codigo-invalido', true);
    await refusal('não é json', 401, 'codigo-invalido', true);
    expect(calls).toEqual([]);
  });
});

describe('envio-encerrado → 403', () => {
  it('14/12 23:59 -03:00 ainda aceita', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:59:00-03:00'));
    expect((await submit(request())).status).toBe(200);
  });
  it('15/12 00:00 -03:00 encerra', async () => {
    vi.setSystemTime(new Date('2026-12-15T00:00:00-03:00'));
    await refusal(request(), 403, 'envio-encerrado');
    expect(calls).toEqual([]);
  });
  it.each([['ausente', undefined], ['inválido', '14/12/2026']])('ATE %s fecha', async (_, value) => {
    vi.stubEnv('ATE', value);
    await refusal(request(), 403, 'envio-encerrado');
    expect(calls).toEqual([]);
  });
});

describe('arte-invalida e arte-grande', () => {
  // T07-07/T07-38: base64 hostil ou arte sem estrutura → nenhum SVG é gerado nem enviado (0 on*, 0 <script> por construção).
  it.each([
    ['GIF', GIF],
    ['base64 com aspas (M1b-1)', 'iVBORw0KGgoAAAA" onerror="x"'],
    ['URL-safe', JPEG_1X1.replace(/\+/g, '-').replace(/\//g, '_')],
    ['espaço', `${PNG_1X1.slice(0, 8)} ${PNG_1X1.slice(8)}`],
    ['data: na frente', `data:image/png;base64,${PNG_1X1}`],
    ['PNG de 8 bytes', btoa('\x89PNG\r\n\x1a\n')],
    ['PNG de 20 bytes', btoa('\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR\0\0\0\x01')],
    ['JPEG de 3 bytes', btoa('\xff\xd8\xff')],
    ['PNG sem IEND', btoa(atob(PNG_1X1).slice(0, -12))],
  ])('%s → 400 arte-invalida, 0 chamadas ao Pinata', async (_, base64) => {
    await refusal(request({ fundo: { tipo: 'arte', base64 } }), 400, 'arte-invalida');
    expect(calls).toEqual([]);
  });

  it('JPEG real passa e sobe com o mime dos bytes', async () => {
    expect((await submit(request({ fundo: { tipo: 'arte', base64: JPEG_1X1 } }))).status).toBe(200);
    expect(await (await file(calls[0])).text()).toContain(`href="data:image/jpeg;base64,${JPEG_1X1}"`);
  });

  it('se montarSvg lançar, a função devolve 400 arte-invalida em JSON (nunca 500 sem corpo) e não chama o Pinata', async () => {
    svgLanca.ligado = true;
    await refusal(request({ fundo: { tipo: 'arte', base64: PNG_1X1 } }), 400, 'arte-invalida');
    expect(calls).toEqual([]);
  });

  it('string acima do limite → 413', async () => {
    await refusal(request({ fundo: { tipo: 'arte', base64: 'A'.repeat(LIMITS.arteCaracteres + 4) } }), 413, 'arte-grande');
  });
  it('bytes acima de 1 MB → 413', async () => {
    const start = '\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR';
    const end = '\0\0\0\0IEND\xaeB`\x82'; // PNG com estrutura (T07-38), 1 MB + 1 byte
    const png = start + '\0'.repeat(LIMITS.arteBytes + 1 - start.length - end.length) + end;
    await refusal(request({ fundo: { tipo: 'arte', base64: btoa(png) } }), 413, 'arte-grande');
  });
  it('corpo acima de ~1,5 MB → 413', async () => {
    await refusal({ ...request(), lixo: 'x'.repeat(LIMITS.corpo) }, 413, 'arte-grande');
    expect(calls).toEqual([]);
  });
});

describe('dado-pessoal → 422', () => {
  it('com campoId', async () => {
    const c = await refusal(request({ campos: [field({ id: 'contato', rotulo: 'Contato', valor: 'fulano@espm.br' })] }), 422, 'dado-pessoal');
    expect(c).toMatchObject({ campoId: 'contato' });
    expect(JSON.stringify(c)).not.toContain('fulano');
  });
  it('rótulo barrado e descrição', async () => {
    expect(await refusal(request({ campos: [field({ id: 'ra', rotulo: 'RA', valor: 'x' })] }), 422, 'dado-pessoal')).toMatchObject({ campoId: 'ra' });
    expect(await refusal(request({ descricao: 'CPF 123.456.789-09' }), 422, 'dado-pessoal')).not.toHaveProperty('campoId');
    expect(calls).toEqual([]);
  });
});

describe('campos-invalidos → 400, sem chamar o Pinata', () => {
  const withField = (extra: string) => JSON.stringify({ ...request(), campos: [field({ id: 'alvo' })] }).replace('"x":50', `"x":${extra}`);

  it.each(['1e400', '"50"', 'null', '-1', '101', '"50\\" onload=\\"x"'])('x = %s', async (x) => {
    expect(await refusal(withField(x), 400, 'campos-invalidos', true)).toMatchObject({ campoId: 'alvo' });
    expect(calls).toEqual([]);
  });

  it.each([
    ['rótulo Transferível', request({ campos: [field({ id: 't', rotulo: 'Transferível', valor: 'sim' })] }), 't'],
    ['id repetido', request({ campos: [field({ id: 'a' }), field({ id: 'a' })] }), 'a'],
    ['tamanho hostil', request({ campos: [field({ id: 'g', tamanho: 'G"><script>' as never })] }), 'g'],
  ])('%s', async (_, body, fieldId) => {
    expect(await refusal(body, 400, 'campos-invalidos')).toMatchObject({ campoId: fieldId });
    expect(calls).toEqual([]);
  });

  it.each([
    ['11 campos', request({ campos: Array.from({ length: 11 }, (_, i) => field({ id: `c${i}` })) })],
    ['0 campos', request({ campos: [] })],
  ])('%s', async (_, body) => {
    await refusal(body, 400, 'campos-invalidos');
    expect(calls).toEqual([]);
  });

});

describe('Pinata falhou / limite (sem repassar o corpo)', () => {
  it('fetch rejeita → 502', async () => {
    responsesPinata = [() => Promise.reject(new TypeError('fetch failed'))];
    await refusal(request(), 502, 'pinata-falhou');
  });

  it('500 com corpo contendo o JWT: a resposta não contém o corpo', async () => {
    responsesPinata = [() => new Response(`{"error":"bad token ${JWT} segredo-do-pinata"}`, { status: 500 })];
    const c = await refusal(request(), 502, 'pinata-falhou');
    expect(JSON.stringify(c)).not.toContain('segredo-do-pinata');
  });

  it('200 sem IpfsHash (ou CID estranho) → 502', async () => {
    responsesPinata = [() => new Response('{"ok":1}', { status: 200 })];
    await refusal(request(), 502, 'pinata-falhou');
    responsesPinata = [() => new Response('{"IpfsHash":"bafy\\" onload"}', { status: 200 })];
    await refusal(request(), 502, 'pinata-falhou');
  });

  it('1º sobe, 2º falha: devolve o erro e não repete o 1º', async () => {
    responsesPinata = [ok('bafyarte111'), () => new Response('erro', { status: 503 })];
    await refusal(request(), 502, 'pinata-falhou');
    expect(calls).toHaveLength(2);
  });

  it('PINATA_JWT ausente → 502 sem chamar a rede', async () => {
    vi.stubEnv('PINATA_JWT', undefined);
    await refusal(request(), 502, 'pinata-falhou');
    expect(calls).toEqual([]);
  });

  // T07-30: só o status decide; 429 é taxa (temporário), não limite.
  it('429 → 502 pinata-falhou (não é limite-atingido)', async () => {
    responsesPinata = [() => new Response('{"error":"rate limit exceeded"}', { status: 429 })];
    await refusal(request(), 502, 'pinata-falhou');
  });

  it.each([
    ['"max uses"', '{"error":{"reason":"KEY_MAX_USES"}}'],
    ['"limit"', 'limit segredo-do-pinata'],
    ['qualquer coisa', 'qualquer coisa segredo-do-pinata'],
  ])('403 com corpo %s → 502 limite-atingido (contrato: 502 Pinata), sem o corpo na resposta', async (_, bodyPinata) => {
    responsesPinata = [() => new Response(bodyPinata, { status: 403 })];
    const c = await refusal(request(), 502, 'limite-atingido');
    expect(JSON.stringify(c)).not.toContain('segredo-do-pinata');
    expect(JSON.stringify(c)).not.toContain('KEY_MAX_USES');
    expect(!c.ok && c.detalhe).toMatch(/CID/); // aponta a saída "já tenho os CIDs"
  });

  it('o corpo do erro do Pinata nem é lido', async () => {
    const lido = vi.fn();
    responsesPinata = [() => {
      const r = new Response('x', { status: 403 });
      for (const m of ['text', 'json', 'arrayBuffer', 'blob'] as const) vi.spyOn(r, m).mockImplementation(lido);
      return r;
    }];
    await refusal(request(), 502, 'limite-atingido');
    expect(lido).not.toHaveBeenCalled();
  });
});

// Volta 2 (revisões T-07 #10): env var com \n no fim (comum ao colar no painel da Vercel) vale sem o \n.
describe('variáveis de ambiente com espaço nas pontas', () => {
  it('ATE "2026-12-14\\n" mantém o envio aberto até 14/12 23:59 -03:00', async () => {
    vi.stubEnv('ATE', '2026-12-14\n');
    vi.setSystemTime(new Date('2026-12-14T23:59:00-03:00'));
    expect((await submit(request())).status).toBe(200);
  });

  it('CODIGO_TURMA "seg-12345\\n" aceita o código "seg-12345"', async () => {
    vi.stubEnv('CODIGO_TURMA', 'seg-12345\n');
    expect((await submit({ ...request(), codigoTurma: 'seg-12345' })).status).toBe(200);
  });

  it('PINATA_JWT "fake-jwt\\n" vai ao header sem a quebra de linha', async () => {
    vi.stubEnv('PINATA_JWT', 'fake-jwt\n');
    expect((await submit(request())).status).toBe(200);
    for (const c of calls) expect((c.init.headers as Record<string, string>).Authorization).toBe('Bearer fake-jwt');
  });

  it('PINATA_JWT só com espaço = ausente → 502 sem chamar a rede', async () => {
    vi.stubEnv('PINATA_JWT', ' \n ');
    await refusal(request(), 502, 'pinata-falhou');
    expect(calls).toEqual([]);
  });
});

// T07-35 (CTO decidiu 20:36): código → prazo → forma/limites → arte → dado pessoal → Pinata.
describe('ordem das recusas', () => {
  const wrong = 'fake-codigo-turma-errado';
  it.each([
    ['campo inválido', { ...request({ campos: [] }), codigoTurma: wrong }],
    ['dado pessoal', { ...request({ descricao: 'fulano@espm.br' }), codigoTurma: wrong }],
    ['arte inválida', { ...request({ fundo: { tipo: 'arte', base64: GIF } }), codigoTurma: wrong }],
    ['corpo gigante', { ...request(), codigoTurma: wrong, lixo: 'x'.repeat(LIMITS.corpo) }],
  ])('código errado + %s → 401', async (_, body) => {
    await refusal(body, 401, 'codigo-invalido');
    expect(calls).toEqual([]);
  });

  it('código errado + prazo vencido + dado pessoal → 401 (não revela o prazo)', async () => {
    vi.setSystemTime(new Date('2026-12-20T12:00:00-03:00'));
    await refusal({ ...request({ descricao: 'fulano@espm.br' }), codigoTurma: wrong }, 401, 'codigo-invalido');
  });

  it.each([['vazio', ''], ['texto', 'não é json'], ['JSON cortado', '{"codigoTurma":'], ['null', 'null']])(
    'corpo %s (não-JSON = código ausente) → 401',
    async (_, raw) => {
      await refusal(raw, 401, 'codigo-invalido', true);
      expect(calls).toEqual([]);
    },
  );

  it('código certo + prazo vencido + pedido inválido → envio-encerrado', async () => {
    vi.setSystemTime(new Date('2026-12-20T12:00:00-03:00'));
    await refusal(request({ campos: [] }), 403, 'envio-encerrado');
  });

  it('código certo + prazo ok + campo inválido E dado pessoal → campos-invalidos', async () => {
    await refusal(request({ campos: [], descricao: 'fulano@espm.br' }), 400, 'campos-invalidos');
  });

  it('arte inválida E dado pessoal → arte-invalida', async () => {
    await refusal(request({ fundo: { tipo: 'arte', base64: GIF }, descricao: 'fulano@espm.br' }), 400, 'arte-invalida');
  });

  it('dado pessoal E sem PINATA_JWT → dado-pessoal', async () => {
    vi.stubEnv('PINATA_JWT', undefined);
    await refusal(request({ descricao: 'fulano@espm.br' }), 422, 'dado-pessoal');
    expect(calls).toEqual([]);
  });
});
