// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NETWORK } from '../chain/network';
import { verifyCids } from './verifyCids';
import { generateMetadata } from './generateMetadata';
import { abbreviate, formatEth } from './format';
import { validateCid, validateCids, validateForm } from './validation';
import type { MetadataForm } from '../contracts/types';

const form: MetadataForm = {
  nome: 'Certificado Trilha de Cripto', descricao: 'Conclusão da trilha',
  emissor: 'Finance ESPM', data: '2026-12-07', identificador: 'EQ-01',
};

describe('validarForm', () => {
  it('formulário completo passa', () => expect(validateForm(form)).toEqual({ ok: true, erros: {} }));
  it.each(Object.keys(form) as (keyof MetadataForm)[])('campo %s vazio é recusado', (c) => {
    for (const empty of ['', '   ']) {
      const r = validateForm({ ...form, [c]: empty });
      expect(r.ok).toBe(false);
      expect(Object.keys(r.erros)).toEqual([c]);
    }
  });
  it('data fora de AAAA-MM-DD é recusada', () => {
    for (const d of ['07/12/2026', '2026-13-01', '2026-02-30', '2026-1-1'])
      expect(validateForm({ ...form, data: d }).erros.data).toMatch(/AAAA-MM-DD/);
  });
  it('sem form nenhum, os 5 faltam', () => expect(Object.keys(validateForm(undefined).erros)).toHaveLength(5));
});

const V0 = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const V1 = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const V1_RAW = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';

describe('CIDs colados', () => {
  it('atalho com só um CID não avança e diz qual falta', () => {
    expect(validateCids(V1, '').ok).toBe(false);
    expect(validateCids(V1, '').mensagem).toMatch(/JSON/);
    expect(validateCids('', V1).mensagem).toMatch(/arte/);
    expect(validateCids(V1, V0).ok).toBe(true);
  });
  it('aceita CIDv0, CIDv1 bafy e CIDv1 raw (bafkrei, o que o Pinata devolve)', () => {
    for (const c of [V0, V1, V1_RAW]) expect(validateCid(c)).toBeNull();
  });
  it('formato impossível avisa, em português', () => {
    const bad: [string, RegExp][] = [
      ['', /Cole/], ['  ', /Cole/], ['abc123', /começar com Qm ou baf/], ['bafy abc', /espaços/], [`${V1.slice(0, 20)} ${V1.slice(20)}`, /espaços/],
      [`ipfs://${V1}`, /ipfs:\/\//], ['bafy/../x', /caractere|curto/],
      ['Qm0' + V0.slice(3), /caractere/], ['QmO' + V0.slice(3), /caractere/], ['Ql' + V0.slice(2), /começar/],
      ['QmI' + V0.slice(3), /caractere/], [V0.slice(0, 2) + 'l' + V0.slice(3), /caractere/],
      ['Qm' + V0.slice(2, 7), /46 caracteres/], ['Qm' + 'a'.repeat(80), /46 caracteres/],
      ['bafkrei' + V1_RAW.slice(7).toUpperCase(), /minúsculas/], [V1.slice(0, -1) + 'A', /minúsculas/], ['bafy', /curto/],
    ];
    for (const [c, msg] of bad) expect(validateCid(c), c).toMatch(msg);
  });
});

describe('gerarMetadado', () => {
  it('é idêntico ao certificado.json da aula', () => {
    expect(generateMetadata(form, 'bafyARTE')).toEqual({
      name: 'Certificado Trilha de Cripto',
      description: 'Conclusão da trilha',
      image: 'ipfs://bafyARTE',
      attributes: [
        { trait_type: 'Emissor', value: 'Finance ESPM' },
        { trait_type: 'Data', value: '2026-12-07' },
        { trait_type: 'Identificador', value: 'EQ-01' },
        { trait_type: 'Transferível', value: 'não' },
      ],
    });
  });
});

describe('formato', () => {
  it('saldo com 4 casas sem perder precisão', () => {
    expect(formatEth(50_000_000_000_000_000n)).toBe('0.0500');
    expect(formatEth(123_456_789_012_345_678n)).toBe('0.1234');
    expect(formatEth(0n)).toBe('0.0000');
  });
  it('abrevia conta', () => expect(abbreviate('0x1234567890abcdef1234567890abcdef0000abcd')).toBe('0x1234…abcd'));
});

describe('conferirCids', () => {
  const G = ['https://g1/ipfs/', 'https://g2/ipfs/'];
  const json = (o: unknown, init: ResponseInit = {}) => new Response(typeof o === 'string' ? o : JSON.stringify(o), init);
  function image(ok: boolean) {
    vi.stubGlobal('Image', class {
      onload?: () => void; onerror?: () => void;
      set src(_: string) { queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.())); }
    });
  }
  afterEach(() => vi.unstubAllGlobals());

  it('json ok, arte ok, image bate → libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ image: 'ipfs://bafyA' })));
    image(true);
    expect(await verifyCids('bafyA', 'bafyJ', G)).toEqual({ json: 'ok', arte: 'ok', imageBate: true, nome: null, liberaEmissao: true });
  });
  it('o fetch do JSON vai com cache: no-store (sem cópia velha do navegador) e com signal', async () => {
    const f = vi.fn(async () => json({ image: 'ipfs://bafyA' }));
    vi.stubGlobal('fetch', f); image(true);
    await verifyCids('bafyA', 'bafyJ', G);
    expect(f).toHaveBeenCalledWith('https://g1/ipfs/bafyJ', expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }));
  });
  it('usa o segundo gateway quando o primeiro falha', async () => {
    const f = vi.fn().mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce(json({ image: 'ipfs://bafyA' }));
    vi.stubGlobal('fetch', f); image(true);
    expect((await verifyCids('bafyA', 'bafyJ', G)).liberaEmissao).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('image não bate → não libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ image: 'ipfs://bafyOUTRA' })));
    image(true);
    const r = await verifyCids('bafyA', 'bafyJ', G);
    expect(r).toMatchObject({ json: 'ok', arte: 'ok', imageBate: false, liberaEmissao: false });
  });
  it('todos os gateways com erro de rede → bloqueado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    image(false);
    expect(await verifyCids('bafyA', 'bafyJ', G)).toEqual({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false });
  });
  it('lista vazia → bloqueado, sem chamar fetch', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect(await verifyCids('bafyA', 'bafyJ', [])).toMatchObject({ json: 'bloqueado', arte: 'bloqueado', liberaEmissao: false });
    expect(f).not.toHaveBeenCalled();
  });
  it('JSON maior que 200 KB → falhou', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(JSON.stringify({ image: 'ipfs://bafyA', x: 'a'.repeat(201 * 1024) }))));
    image(true);
    const r = await verifyCids('bafyA', 'bafyJ', G);
    expect(r).toMatchObject({ json: 'falhou', imageBate: null, liberaEmissao: false });
  });
  it('abriu mas não é JSON → falhou', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json('<html>oi</html>')));
    image(true);
    expect((await verifyCids('bafyA', 'bafyJ', G)).json).toBe('falhou');
  });
  it('arte não carrega → não libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ image: 'ipfs://bafyA' })));
    image(false);
    expect(await verifyCids('bafyA', 'bafyJ', G)).toMatchObject({ json: 'ok', arte: 'falhou', liberaEmissao: false });
  });
});

// T-10 item 6: gateways públicos limitam o uso (429 em 10/12: só o Pinata serviu). Ordem e lista de REDE.gatewaysIpfs não mudam.
describe('conferirCids com os gateways da rede (429 e ordem)', () => {
  const JSON_OK = () => new Response(JSON.stringify({ image: 'ipfs://bafyA' }), { status: 200 });
  const busy = (status = 429) => new Response('', { status });
  function images(loads: (url: string) => boolean) {
    const urls: string[] = [];
    vi.stubGlobal('Image', class {
      onload?: () => void; onerror?: () => void;
      set src(u: string) { urls.push(u); queueMicrotask(() => (loads(u) ? this.onload?.() : this.onerror?.())); }
    });
    return urls;
  }
  afterEach(() => vi.unstubAllGlobals());

  it('a lista e a ordem dos gateways continuam as medidas em 10/12', () => {
    expect(NETWORK.gatewaysIpfs).toEqual(['https://gateway.pinata.cloud/ipfs/', 'https://4everland.io/ipfs/', 'https://ipfs.io/ipfs/']);
  });
  it.each([429, 500, 503])('JSON: gateway que devolve %i passa para o próximo e, se ele serve, libera', async (status) => {
    const f = vi.fn().mockResolvedValueOnce(busy(status)).mockResolvedValueOnce(JSON_OK());
    vi.stubGlobal('fetch', f); images(() => true);
    expect(await verifyCids('bafyA', 'bafyJ')).toEqual({ json: 'ok', arte: 'ok', imageBate: true, nome: null, liberaEmissao: true });
    expect(f.mock.calls.map((c) => c[0])).toEqual([NETWORK.gatewaysIpfs[0] + 'bafyJ', NETWORK.gatewaysIpfs[1] + 'bafyJ']);
  });
  it('JSON: 429 nos dois primeiros e o terceiro serve: tentou os 3, em ordem', async () => {
    const f = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(JSON_OK());
    vi.stubGlobal('fetch', f); images(() => true);
    expect((await verifyCids('bafyA', 'bafyJ')).liberaEmissao).toBe(true);
    expect(f.mock.calls.map((c) => c[0])).toEqual(NETWORK.gatewaysIpfs.map((g) => g + 'bafyJ'));
  });
  it('todos os gateways respondem 429: o JSON é "falhou" (houve resposta), nunca "bloqueado"', async () => {
    const f = vi.fn(async () => busy());
    vi.stubGlobal('fetch', f); images(() => false);
    const r = await verifyCids('bafyA', 'bafyJ');
    expect(r).toEqual({ json: 'falhou', arte: 'falhou', imageBate: null, nome: null, liberaEmissao: false });
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('429 só no JSON e a arte abre: json falhou, arte ok, não libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => busy())); images(() => true);
    expect(await verifyCids('bafyA', 'bafyJ')).toMatchObject({ json: 'falhou', arte: 'ok', liberaEmissao: false });
  });
  it('T10-08: duas conferências seguidas do mesmo par pedem URLs de arte DIFERENTES (o navegador não reaproveita o cache)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => JSON_OK()));
    const urls = images(() => true);
    await verifyCids('bafyA', 'bafyJ');
    await verifyCids('bafyA', 'bafyJ');
    expect(urls).toHaveLength(2);
    expect(urls[0]).not.toBe(urls[1]);
    urls.forEach((u) => expect(u.startsWith(NETWORK.gatewaysIpfs[0] + 'bafyA')).toBe(true));
  });
  it('a arte (<img>) tenta os 3 gateways em ordem e para no primeiro que carrega', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => JSON_OK()));
    const urls = images((u) => u.startsWith(NETWORK.gatewaysIpfs[2]));
    expect((await verifyCids('bafyA', 'bafyJ')).arte).toBe('ok');
    expect(urls).toHaveLength(3);
    urls.forEach((u, i) => expect(u.startsWith(NETWORK.gatewaysIpfs[i] + 'bafyA')).toBe(true)); // prefixo: o sufixo ?conferir= é único por chamada
    urls.length = 0;
    images(() => true);
    vi.stubGlobal('Image', class { onload?: () => void; set src(u: string) { urls.push(u); queueMicrotask(() => this.onload?.()); } });
    await verifyCids('bafyA', 'bafyJ');
    expect(urls).toHaveLength(1); // o 1º serviu: não pergunta aos outros
    expect(urls[0].startsWith(NETWORK.gatewaysIpfs[0] + 'bafyA')).toBe(true);
  });
});

// F7v1 P1-1 (nome) e H1-1/H1-2 (par igual; CID de controle)
describe('conferirCids F7v1', () => {
  const G = ['https://g1/ipfs/', 'https://g2/ipfs/'];
  const resp = (o: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(o), init);
  const image = (ok: boolean) => vi.stubGlobal('Image', class {
    onload?: () => void; onerror?: () => void;
    set src(_: string) { queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.())); }
  });
  const callsOnControl = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter((c) => String(c[0]).endsWith('bafkqaaa'));
  afterEach(() => vi.unstubAllGlobals());

  it('P1-1: nome = o name do JSON; sem name, ou name que não é texto, ou vazio → null', async () => {
    image(true);
    for (const [body, expected] of [[{ name: 'Equipe A', image: 'ipfs://bafyA' }, 'Equipe A'], [{ image: 'ipfs://bafyA' }, null], [{ name: 7, image: 'ipfs://bafyA' }, null], [{ name: '  ', image: 'ipfs://bafyA' }, null]] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => resp(body)));
      expect((await verifyCids('bafyA', 'bafyJ', G)).nome, JSON.stringify(body)).toBe(expected);
    }
  });
  it('P1-1: JSON que não abriu → nome null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 }))); image(true);
    expect((await verifyCids('bafyA', 'bafyJ', G)).nome).toBeNull();
  });
  it('H1-1: o mesmo CID nos dois campos → falhou, não libera e 0 chamadas de rede (fetch e imagem)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const img = vi.fn(); vi.stubGlobal('Image', class { constructor() { img(); } });
    expect(await verifyCids('bafyX', 'bafyX', G)).toEqual({ json: 'falhou', arte: 'falhou', imageBate: null, nome: null, liberaEmissao: false });
    expect(f).not.toHaveBeenCalled();
    expect(img).not.toHaveBeenCalled();
  });
  it('H1-2: o fetch do CID lança (pasta sem CORS) mas o controle responde 429 → "falhou", não "bloqueado"', async () => {
    const f = vi.fn(async (u: string) => { if (u.endsWith('bafkqaaa')) return new Response('', { status: 429 }); throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', f); image(false);
    expect(await verifyCids('bafyA', 'bafyJ', G)).toMatchObject({ json: 'falhou', arte: 'falhou', liberaEmissao: false });
    expect(callsOnControl(f)).toHaveLength(G.length); // testa o controle nos mesmos gateways
    expect(callsOnControl(f)[0][1]).toMatchObject({ redirect: 'manual', cache: 'no-store' });
  });
  it('H1-2: redirecionamento opaco no controle também prova a rede', async () => {
    const opaque = { type: 'opaqueredirect', status: 0 } as Response;
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { if (u.endsWith('bafkqaaa')) return opaque; throw new TypeError('x'); })); image(false);
    expect((await verifyCids('bafyA', 'bafyJ', G)).json).toBe('falhou');
  });
  it('H1-2: nem o controle responde (todos lançam) → "bloqueado"', async () => {
    const f = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', f); image(false);
    expect(await verifyCids('bafyA', 'bafyJ', G)).toMatchObject({ json: 'bloqueado', arte: 'bloqueado', liberaEmissao: false });
    expect(callsOnControl(f)).toHaveLength(G.length);
  });
  it('H1-2: arquivo ok → o controle não é pedido (0 chamadas a bafkqaaa)', async () => {
    const f = vi.fn(async () => resp({ name: 'x', image: 'ipfs://bafyA' }));
    vi.stubGlobal('fetch', f); image(true);
    await verifyCids('bafyA', 'bafyJ', G);
    expect(callsOnControl(f)).toHaveLength(0);
  });
  it('H1-2: gateway que respondeu (429) → o controle não é pedido', async () => {
    const f = vi.fn(async () => new Response('', { status: 429 }));
    vi.stubGlobal('fetch', f); image(false);
    await verifyCids('bafyA', 'bafyJ', G);
    expect(callsOnControl(f)).toHaveLength(0);
  });
});
