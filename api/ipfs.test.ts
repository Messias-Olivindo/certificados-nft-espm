// @vitest-environment node
// Pinata SEMPRE simulado (fetch trocado): nenhum teste chama a rede de verdade.
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { RespostaIpfs } from '../src/contracts/certificado';
import { GET, POST } from './ipfs';
import { LIMITES, montarSvg } from '../src/certificado/index';
import { GIF, JPEG_1X1, PNG_1X1, campo, pedido } from '../src/certificado/fixtures';

// montarSvg verdadeiro, com uma chave para forçá-lo a lançar (prova de que a função nunca deixa a exceção vazar).
const svgLanca = vi.hoisted(() => ({ ligado: false }));
vi.mock('../src/certificado/svg.ts', async (original) => {
  const m = await original<typeof import('../src/certificado/svg.ts')>();
  return { ...m, montarSvg: (...a: Parameters<typeof m.montarSvg>) => {
    if (svgLanca.ligado) throw new Error('A arte não é um PNG ou JPG válido (base64 inválido).');
    return m.montarSvg(...a);
  } };
});

const JWT = 'fake-jwt-pinata-eyFAKE';
const CODIGO = 'fake-codigo-turma-123';
const PINATA = 'https://api.pinata.cloud/pinning/pinFileToIPFS';

type Chamada = { url: string; init: RequestInit };
let chamadas: Chamada[];
let respostasPinata: (() => Response | Promise<Response>)[];
let consoles: MockInstance[];

const ok = (cid: string) => () => new Response(JSON.stringify({ IpfsHash: cid, PinSize: 1, Timestamp: 'x' }), { status: 200 });

beforeEach(() => {
  svgLanca.ligado = false;
  chamadas = [];
  respostasPinata = [ok('bafyarte111'), ok('bafyjson222')];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    chamadas.push({ url, init });
    const proxima = respostasPinata.shift();
    if (!proxima) throw new Error('chamada a mais ao Pinata');
    return proxima();
  }));
  vi.stubEnv('CODIGO_TURMA', CODIGO);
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
async function enviar(corpo: unknown, cru = false) {
  const res = await POST(new Request('https://site/api/ipfs', { method: 'POST', body: cru ? (corpo as string) : JSON.stringify(corpo) }));
  const texto = await res.text();
  expect(res.headers.get('content-type')).toBe('application/json-QA');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(texto).not.toContain(JWT);
  expect(texto).not.toContain(CODIGO);
  return { status: res.status, corpo: JSON.parse(texto) as RespostaIpfs };
}

async function recusa(corpo: unknown, status: number, erro: string, cru = false) {
  const r = await enviar(corpo, cru);
  expect(r).toMatchObject({ status, corpo: { ok: false, erro } });
  if (!r.corpo.ok) expect(r.corpo.detalhe.length).toBeGreaterThan(5);
  return r.corpo;
}

const arquivo = async (c: Chamada) => (c.init.body as FormData).get('file') as File;

describe('caminho feliz (item 6/8)', () => {
  it('sobe o SVG refeito e o JSON, públicos, pelo endpoint legado, e devolve os 2 CIDs', async () => {
    const p = { ...pedido({ fundo: { tipo: 'arte', base64: PNG_1X1 } }), svg: '<svg><script>alert(1)</script></svg>' };
    const r = await enviar(p);
    expect(r).toEqual({ status: 200, corpo: { ok: true, cidArte: 'bafyarte111', cidJson: 'bafyjson222' } });

    expect(chamadas.map((c) => c.url)).toEqual([PINATA, PINATA]);
    for (const c of chamadas) {
      expect(c.init.method).toBe('POST');
      expect((c.init.headers as Record<string, string>).Authorization).toBe(`Bearer ${JWT}`);
      const form = c.init.body as FormData;
      expect(JSON.parse(form.get('pinataOptions') as string)).toEqual({ cidVersion: 1 });
      expect(form.has('network')).toBe(false);
    }

    const svg = await arquivo(chamadas[0]);
    expect([svg.name, svg.type]).toEqual(['certificado.svg', 'image/svg+xml']);
    expect(await svg.text()).toBe(montarSvg(p.fundo, p.campos)); // refeito pelo servidor
    expect(await svg.text()).not.toContain('<script');

    const json = await arquivo(chamadas[1]);
    expect([json.name, json.type]).toEqual(['certificado.json', 'application/json']);
    const meta = JSON.parse(await json.text());
    expect(meta.image).toBe('ipfs://bafyarte111');
    expect(meta.attributes.at(-1)).toEqual({ trait_type: 'Transferível', value: 'não' });
    expect(meta.attributes).toHaveLength(4);
  });

  it('modelo pronto também sobe; mime falso no pedido é ignorado (mime vem dos bytes)', async () => {
    expect((await enviar(pedido())).status).toBe(200);
    chamadas = [];
    respostasPinata = [ok('bafyarte111'), ok('bafyjson222')];
    expect((await enviar(pedido({ fundo: { tipo: 'arte', base64: PNG_1X1, mime: 'image/gif" onload="x' } as never }))).status).toBe(200);
    const svg = await (await arquivo(chamadas[0])).text();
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
    ['errado', { ...pedido(), codigoTurma: 'fake-codigo-turma-124' }],
    ['vazio', { ...pedido(), codigoTurma: '' }],
    ['tamanho diferente', { ...pedido(), codigoTurma: 'x' }],
    ['ausente', { ...pedido(), codigoTurma: undefined }],
    ['número', { ...pedido(), codigoTurma: 123 }],
  ])('código %s', async (_, corpo) => {
    await recusa(corpo, 401, 'codigo-invalido');
    expect(chamadas).toEqual([]);
  });

  it.each([['ausente', undefined], ['vazio', '']])('CODIGO_TURMA %s: nenhum código passa, nem vazio', async (_, valor) => {
    vi.stubEnv('CODIGO_TURMA', valor);
    await recusa(pedido(), 401, 'codigo-invalido');
    await recusa({ ...pedido(), codigoTurma: '' }, 401, 'codigo-invalido');
    expect(chamadas).toEqual([]);
  });

  // T07-44 (T-12 f): sem CODIGO_TURMA e sem codigoTurma no corpo, "nada" não pode ser igual a "nada".
  it.each([['ausente', undefined], ['vazio', '']])('CODIGO_TURMA %s e corpo SEM codigoTurma → 401', async (_, valor) => {
    vi.stubEnv('CODIGO_TURMA', valor);
    await recusa({ ...pedido(), codigoTurma: undefined }, 401, 'codigo-invalido');
    await recusa('{}', 401, 'codigo-invalido', true);
    await recusa('não é json', 401, 'codigo-invalido', true);
    expect(chamadas).toEqual([]);
  });
});

describe('envio-encerrado → 403', () => {
  it('14/12 23:59 -03:00 ainda aceita', async () => {
    vi.setSystemTime(new Date('2026-12-14T23:59:00-03:00'));
    expect((await enviar(pedido())).status).toBe(200);
  });
  it('15/12 00:00 -03:00 encerra', async () => {
    vi.setSystemTime(new Date('2026-12-15T00:00:00-03:00'));
    await recusa(pedido(), 403, 'envio-encerrado');
    expect(chamadas).toEqual([]);
  });
  it.each([['ausente', undefined], ['inválido', '14/12/2026']])('ATE %s fecha', async (_, valor) => {
    vi.stubEnv('ATE', valor);
    await recusa(pedido(), 403, 'envio-encerrado');
    expect(chamadas).toEqual([]);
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
    await recusa(pedido({ fundo: { tipo: 'arte', base64 } }), 400, 'arte-invalida');
    expect(chamadas).toEqual([]);
  });

  it('JPEG real passa e sobe com o mime dos bytes', async () => {
    expect((await enviar(pedido({ fundo: { tipo: 'arte', base64: JPEG_1X1 } }))).status).toBe(200);
    expect(await (await arquivo(chamadas[0])).text()).toContain(`href="data:image/jpeg;base64,${JPEG_1X1}"`);
  });

  it('se montarSvg lançar, a função devolve 400 arte-invalida em JSON (nunca 500 sem corpo) e não chama o Pinata', async () => {
    svgLanca.ligado = true;
    await recusa(pedido({ fundo: { tipo: 'arte', base64: PNG_1X1 } }), 400, 'arte-invalida');
    expect(chamadas).toEqual([]);
  });

  it('string acima do limite → 413', async () => {
    await recusa(pedido({ fundo: { tipo: 'arte', base64: 'A'.repeat(LIMITES.arteCaracteres + 4) } }), 413, 'arte-grande');
  });
  it('bytes acima de 1 MB → 413', async () => {
    const inicio = '\x89PNG\r\n\x1a\n\0\0\0\x0dIHDR';
    const fim = '\0\0\0\0IEND\xaeB`\x82'; // PNG com estrutura (T07-38), 1 MB + 1 byte
    const png = inicio + '\0'.repeat(LIMITES.arteBytes + 1 - inicio.length - fim.length) + fim;
    await recusa(pedido({ fundo: { tipo: 'arte', base64: btoa(png) } }), 413, 'arte-grande');
  });
  it('corpo acima de ~1,5 MB → 413', async () => {
    await recusa({ ...pedido(), lixo: 'x'.repeat(LIMITES.corpo) }, 413, 'arte-grande');
    expect(chamadas).toEqual([]);
  });
});

describe('dado-pessoal → 422', () => {
  it('com campoId', async () => {
    const c = await recusa(pedido({ campos: [campo({ id: 'contato', rotulo: 'Contato', valor: 'fulano@espm.br' })] }), 422, 'dado-pessoal');
    expect(c).toMatchObject({ campoId: 'contato' });
    expect(JSON.stringify(c)).not.toContain('fulano');
  });
  it('rótulo barrado e descrição', async () => {
    expect(await recusa(pedido({ campos: [campo({ id: 'ra', rotulo: 'RA', valor: 'x' })] }), 422, 'dado-pessoal')).toMatchObject({ campoId: 'ra' });
    expect(await recusa(pedido({ descricao: 'CPF 123.456.789-09' }), 422, 'dado-pessoal')).not.toHaveProperty('campoId');
    expect(chamadas).toEqual([]);
  });
});

describe('campos-invalidos → 400, sem chamar o Pinata', () => {
  const comCampo = (extra: string) => JSON.stringify({ ...pedido(), campos: [campo({ id: 'alvo' })] }).replace('"x":50', `"x":${extra}`);

  it.each(['1e400', '"50"', 'null', '-1', '101', '"50\\" onload=\\"x"'])('x = %s', async (x) => {
    expect(await recusa(comCampo(x), 400, 'campos-invalidos', true)).toMatchObject({ campoId: 'alvo' });
    expect(chamadas).toEqual([]);
  });

  it.each([
    ['rótulo Transferível', pedido({ campos: [campo({ id: 't', rotulo: 'Transferível', valor: 'sim' })] }), 't'],
    ['id repetido', pedido({ campos: [campo({ id: 'a' }), campo({ id: 'a' })] }), 'a'],
    ['tamanho hostil', pedido({ campos: [campo({ id: 'g', tamanho: 'G"><script>' as never })] }), 'g'],
  ])('%s', async (_, corpo, campoId) => {
    expect(await recusa(corpo, 400, 'campos-invalidos')).toMatchObject({ campoId });
    expect(chamadas).toEqual([]);
  });

  it.each([
    ['11 campos', pedido({ campos: Array.from({ length: 11 }, (_, i) => campo({ id: `c${i}` })) })],
    ['0 campos', pedido({ campos: [] })],
  ])('%s', async (_, corpo) => {
    await recusa(corpo, 400, 'campos-invalidos');
    expect(chamadas).toEqual([]);
  });

});

describe('Pinata falhou / limite (sem repassar o corpo)', () => {
  it('fetch rejeita → 502', async () => {
    respostasPinata = [() => Promise.reject(new TypeError('fetch failed'))];
    await recusa(pedido(), 502, 'pinata-falhou');
  });

  it('500 com corpo contendo o JWT: a resposta não contém o corpo', async () => {
    respostasPinata = [() => new Response(`{"error":"bad token ${JWT} segredo-do-pinata"}`, { status: 500 })];
    const c = await recusa(pedido(), 502, 'pinata-falhou');
    expect(JSON.stringify(c)).not.toContain('segredo-do-pinata');
  });

  it('200 sem IpfsHash (ou CID estranho) → 502', async () => {
    respostasPinata = [() => new Response('{"ok":1}', { status: 200 })];
    await recusa(pedido(), 502, 'pinata-falhou');
    respostasPinata = [() => new Response('{"IpfsHash":"bafy\\" onload"}', { status: 200 })];
    await recusa(pedido(), 502, 'pinata-falhou');
  });

  it('1º sobe, 2º falha: devolve o erro e não repete o 1º', async () => {
    respostasPinata = [ok('bafyarte111'), () => new Response('erro', { status: 503 })];
    await recusa(pedido(), 502, 'pinata-falhou');
    expect(chamadas).toHaveLength(2);
  });

  it('PINATA_JWT ausente → 502 sem chamar a rede', async () => {
    vi.stubEnv('PINATA_JWT', undefined);
    await recusa(pedido(), 502, 'pinata-falhou');
    expect(chamadas).toEqual([]);
  });

  // T07-30: só o status decide; 429 é taxa (temporário), não limite.
  it('429 → 502 pinata-falhou (não é limite-atingido)', async () => {
    respostasPinata = [() => new Response('{"error":"rate limit exceeded"}', { status: 429 })];
    await recusa(pedido(), 502, 'pinata-falhou');
  });

  it.each([
    ['"max uses"', '{"error":{"reason":"KEY_MAX_USES"}}'],
    ['"limit"', 'limit segredo-do-pinata'],
    ['qualquer coisa', 'qualquer coisa segredo-do-pinata'],
  ])('403 com corpo %s → 502 limite-atingido (contrato: 502 Pinata), sem o corpo na resposta', async (_, corpoPinata) => {
    respostasPinata = [() => new Response(corpoPinata, { status: 403 })];
    const c = await recusa(pedido(), 502, 'limite-atingido');
    expect(JSON.stringify(c)).not.toContain('segredo-do-pinata');
    expect(JSON.stringify(c)).not.toContain('KEY_MAX_USES');
    expect(!c.ok && c.detalhe).toMatch(/CID/); // aponta a saída "já tenho os CIDs"
  });

  it('o corpo do erro do Pinata nem é lido', async () => {
    const lido = vi.fn();
    respostasPinata = [() => {
      const r = new Response('x', { status: 403 });
      for (const m of ['text', 'json', 'arrayBuffer', 'blob'] as const) vi.spyOn(r, m).mockImplementation(lido);
      return r;
    }];
    await recusa(pedido(), 502, 'limite-atingido');
    expect(lido).not.toHaveBeenCalled();
  });
});

// Volta 2 (revisões T-07 #10): env var com \n no fim (comum ao colar no painel da Vercel) vale sem o \n.
describe('variáveis de ambiente com espaço nas pontas', () => {
  it('ATE "2026-12-14\\n" mantém o envio aberto até 14/12 23:59 -03:00', async () => {
    vi.stubEnv('ATE', '2026-12-14\n');
    vi.setSystemTime(new Date('2026-12-14T23:59:00-03:00'));
    expect((await enviar(pedido())).status).toBe(200);
  });

  it('CODIGO_TURMA "seg-12345\\n" aceita o código "seg-12345"', async () => {
    vi.stubEnv('CODIGO_TURMA', 'seg-12345\n');
    expect((await enviar({ ...pedido(), codigoTurma: 'seg-12345' })).status).toBe(200);
  });

  it('PINATA_JWT "fake-jwt\\n" vai ao header sem a quebra de linha', async () => {
    vi.stubEnv('PINATA_JWT', 'fake-jwt\n');
    expect((await enviar(pedido())).status).toBe(200);
    for (const c of chamadas) expect((c.init.headers as Record<string, string>).Authorization).toBe('Bearer fake-jwt');
  });

  it('PINATA_JWT só com espaço = ausente → 502 sem chamar a rede', async () => {
    vi.stubEnv('PINATA_JWT', ' \n ');
    await recusa(pedido(), 502, 'pinata-falhou');
    expect(chamadas).toEqual([]);
  });
});

// T07-35 (CTO decidiu 20:36): código → prazo → forma/limites → arte → dado pessoal → Pinata.
describe('ordem das recusas', () => {
  const errado = 'fake-codigo-turma-errado';
  it.each([
    ['campo inválido', { ...pedido({ campos: [] }), codigoTurma: errado }],
    ['dado pessoal', { ...pedido({ descricao: 'fulano@espm.br' }), codigoTurma: errado }],
    ['arte inválida', { ...pedido({ fundo: { tipo: 'arte', base64: GIF } }), codigoTurma: errado }],
    ['corpo gigante', { ...pedido(), codigoTurma: errado, lixo: 'x'.repeat(LIMITES.corpo) }],
  ])('código errado + %s → 401', async (_, corpo) => {
    await recusa(corpo, 401, 'codigo-invalido');
    expect(chamadas).toEqual([]);
  });

  it('código errado + prazo vencido + dado pessoal → 401 (não revela o prazo)', async () => {
    vi.setSystemTime(new Date('2026-12-20T12:00:00-03:00'));
    await recusa({ ...pedido({ descricao: 'fulano@espm.br' }), codigoTurma: errado }, 401, 'codigo-invalido');
  });

  it.each([['vazio', ''], ['texto', 'não é json'], ['JSON cortado', '{"codigoTurma":'], ['null', 'null']])(
    'corpo %s (não-JSON = código ausente) → 401',
    async (_, cru) => {
      await recusa(cru, 401, 'codigo-invalido', true);
      expect(chamadas).toEqual([]);
    },
  );

  it('código certo + prazo vencido + pedido inválido → envio-encerrado', async () => {
    vi.setSystemTime(new Date('2026-12-20T12:00:00-03:00'));
    await recusa(pedido({ campos: [] }), 403, 'envio-encerrado');
  });

  it('código certo + prazo ok + campo inválido E dado pessoal → campos-invalidos', async () => {
    await recusa(pedido({ campos: [], descricao: 'fulano@espm.br' }), 400, 'campos-invalidos');
  });

  it('arte inválida E dado pessoal → arte-invalida', async () => {
    await recusa(pedido({ fundo: { tipo: 'arte', base64: GIF }, descricao: 'fulano@espm.br' }), 400, 'arte-invalida');
  });

  it('dado pessoal E sem PINATA_JWT → dado-pessoal', async () => {
    vi.stubEnv('PINATA_JWT', undefined);
    await recusa(pedido({ descricao: 'fulano@espm.br' }), 422, 'dado-pessoal');
    expect(chamadas).toEqual([]);
  });
});
