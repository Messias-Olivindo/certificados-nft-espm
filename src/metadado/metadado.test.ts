// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REDE } from '../cadeia/rede';
import { conferirCids } from './conferirCids';
import { gerarMetadado } from './gerarMetadado';
import { abreviar, formatarEth } from './formato';
import { validarCid, validarCids, validarForm } from './validacao';
import type { FormMetadado } from '../contracts/tipos';

const form: FormMetadado = {
  nome: 'Certificado Trilha de Cripto', descricao: 'Conclusão da trilha',
  emissor: 'Finance ESPM', data: '2026-12-07', identificador: 'EQ-01',
};

describe('validarForm', () => {
  it('formulário completo passa', () => expect(validarForm(form)).toEqual({ ok: true, erros: {} }));
  it.each(Object.keys(form) as (keyof FormMetadado)[])('campo %s vazio é recusado', (c) => {
    for (const vazio of ['', '   ']) {
      const r = validarForm({ ...form, [c]: vazio });
      expect(r.ok).toBe(false);
      expect(Object.keys(r.erros)).toEqual([c]);
    }
  });
  it('data fora de AAAA-MM-DD é recusada', () => {
    for (const d of ['07/12/2026', '2026-13-01', '2026-02-30', '2026-1-1'])
      expect(validarForm({ ...form, data: d }).erros.data).toMatch(/AAAA-MM-DD/);
  });
  it('sem form nenhum, os 5 faltam', () => expect(Object.keys(validarForm(undefined).erros)).toHaveLength(5));
});

const V0 = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const V1 = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const V1_RAW = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';

describe('CIDs colados', () => {
  it('atalho com só um CID não avança e diz qual falta', () => {
    expect(validarCids(V1, '').ok).toBe(false);
    expect(validarCids(V1, '').mensagem).toMatch(/JSON/);
    expect(validarCids('', V1).mensagem).toMatch(/arte/);
    expect(validarCids(V1, V0).ok).toBe(true);
  });
  it('aceita CIDv0, CIDv1 bafy e CIDv1 raw (bafkrei, o que o Pinata devolve)', () => {
    for (const c of [V0, V1, V1_RAW]) expect(validarCid(c)).toBeNull();
  });
  it('formato impossível avisa, em português', () => {
    const ruins: [string, RegExp][] = [
      ['', /Cole/], ['  ', /Cole/], ['abc123', /começar com Qm ou baf/], ['bafy abc', /espaços/], [`${V1.slice(0, 20)} ${V1.slice(20)}`, /espaços/],
      [`ipfs://${V1}`, /ipfs:\/\//], ['bafy/../x', /caractere|curto/],
      ['Qm0' + V0.slice(3), /caractere/], ['QmO' + V0.slice(3), /caractere/], ['Ql' + V0.slice(2), /começar/],
      ['QmI' + V0.slice(3), /caractere/], [V0.slice(0, 2) + 'l' + V0.slice(3), /caractere/],
      ['Qm' + V0.slice(2, 7), /46 caracteres/], ['Qm' + 'a'.repeat(80), /46 caracteres/],
      ['bafkrei' + V1_RAW.slice(7).toUpperCase(), /minúsculas/], [V1.slice(0, -1) + 'A', /minúsculas/], ['bafy', /curto/],
    ];
    for (const [c, msg] of ruins) expect(validarCid(c), c).toMatch(msg);
  });
});

describe('gerarMetadado', () => {
  it('é idêntico ao certificado.json da aula', () => {
    expect(gerarMetadado(form, 'bafyARTE')).toEqual({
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
    expect(formatarEth(50_000_000_000_000_000n)).toBe('0.0500');
    expect(formatarEth(123_456_789_012_345_678n)).toBe('0.1234');
    expect(formatarEth(0n)).toBe('0.0000');
  });
  it('abrevia conta', () => expect(abreviar('0x1234567890abcdef1234567890abcdef0000abcd')).toBe('0x1234…abcd'));
});

describe('conferirCids', () => {
  const G = ['https://g1/ipfs/', 'https://g2/ipfs/'];
  const json = (o: unknown, init: ResponseInit = {}) => new Response(typeof o === 'string' ? o : JSON.stringify(o), init);
  function imagem(ok: boolean) {
    vi.stubGlobal('Image', class {
      onload?: () => void; onerror?: () => void;
      set src(_: string) { queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.())); }
    });
  }
  afterEach(() => vi.unstubAllGlobals());

  it('json ok, arte ok, image bate → libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ image: 'ipfs://bafyA' })));
    imagem(true);
    expect(await conferirCids('bafyA', 'bafyJ', G)).toEqual({ json: 'ok', arte: 'ok', imageBate: true, nome: null, liberaEmissao: true });
  });
  it('o fetch do JSON vai com cache: no-store (sem cópia velha do navegador) e com signal', async () => {
    const f = vi.fn(async () => json({ image: 'ipfs://bafyA' }));
    vi.stubGlobal('fetch', f); imagem(true);
    await conferirCids('bafyA', 'bafyJ', G);
    expect(f).toHaveBeenCalledWith('https://g1/ipfs/bafyJ', expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }));
  });
  it('usa o segundo gateway quando o primeiro falha', async () => {
    const f = vi.fn().mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce(json({ image: 'ipfs://bafyA' }));
    vi.stubGlobal('fetch', f); imagem(true);
    expect((await conferirCids('bafyA', 'bafyJ', G)).liberaEmissao).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('image não bate → não libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ image: 'ipfs://bafyOUTRA' })));
    imagem(true);
    const r = await conferirCids('bafyA', 'bafyJ', G);
    expect(r).toMatchObject({ json: 'ok', arte: 'ok', imageBate: false, liberaEmissao: false });
  });
  it('todos os gateways com erro de rede → bloqueado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    imagem(false);
    expect(await conferirCids('bafyA', 'bafyJ', G)).toEqual({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false });
  });
  it('lista vazia → bloqueado, sem chamar fetch', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    expect(await conferirCids('bafyA', 'bafyJ', [])).toMatchObject({ json: 'bloqueado', arte: 'bloqueado', liberaEmissao: false });
    expect(f).not.toHaveBeenCalled();
  });
  it('JSON maior que 200 KB → falhou', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(JSON.stringify({ image: 'ipfs://bafyA', x: 'a'.repeat(201 * 1024) }))));
    imagem(true);
    const r = await conferirCids('bafyA', 'bafyJ', G);
    expect(r).toMatchObject({ json: 'falhou', imageBate: null, liberaEmissao: false });
  });
  it('abriu mas não é JSON → falhou', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json('<html>oi</html>')));
    imagem(true);
    expect((await conferirCids('bafyA', 'bafyJ', G)).json).toBe('falhou');
  });
  it('arte não carrega → não libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ image: 'ipfs://bafyA' })));
    imagem(false);
    expect(await conferirCids('bafyA', 'bafyJ', G)).toMatchObject({ json: 'ok', arte: 'falhou', liberaEmissao: false });
  });
});

// T-10 item 6: gateways públicos limitam o uso (429 em 10/12: só o Pinata serviu). Ordem e lista de REDE.gatewaysIpfs não mudam.
describe('conferirCids com os gateways da rede (429 e ordem)', () => {
  const JSON_OK = () => new Response(JSON.stringify({ image: 'ipfs://bafyA' }), { status: 200 });
  const ocupado = (status = 429) => new Response('', { status });
  function imagens(carrega: (url: string) => boolean) {
    const urls: string[] = [];
    vi.stubGlobal('Image', class {
      onload?: () => void; onerror?: () => void;
      set src(u: string) { urls.push(u); queueMicrotask(() => (carrega(u) ? this.onload?.() : this.onerror?.())); }
    });
    return urls;
  }
  afterEach(() => vi.unstubAllGlobals());

  it('a lista e a ordem dos gateways continuam as medidas em 10/12', () => {
    expect(REDE.gatewaysIpfs).toEqual(['https://gateway.pinata.cloud/ipfs/', 'https://4everland.io/ipfs/', 'https://ipfs.io/ipfs/']);
  });
  it.each([429, 500, 503])('JSON: gateway que devolve %i passa para o próximo e, se ele serve, libera', async (status) => {
    const f = vi.fn().mockResolvedValueOnce(ocupado(status)).mockResolvedValueOnce(JSON_OK());
    vi.stubGlobal('fetch', f); imagens(() => true);
    expect(await conferirCids('bafyA', 'bafyJ')).toEqual({ json: 'ok', arte: 'ok', imageBate: true, nome: null, liberaEmissao: true });
    expect(f.mock.calls.map((c) => c[0])).toEqual([REDE.gatewaysIpfs[0] + 'bafyJ', REDE.gatewaysIpfs[1] + 'bafyJ']);
  });
  it('JSON: 429 nos dois primeiros e o terceiro serve: tentou os 3, em ordem', async () => {
    const f = vi.fn().mockResolvedValueOnce(ocupado()).mockResolvedValueOnce(ocupado()).mockResolvedValueOnce(JSON_OK());
    vi.stubGlobal('fetch', f); imagens(() => true);
    expect((await conferirCids('bafyA', 'bafyJ')).liberaEmissao).toBe(true);
    expect(f.mock.calls.map((c) => c[0])).toEqual(REDE.gatewaysIpfs.map((g) => g + 'bafyJ'));
  });
  it('todos os gateways respondem 429: o JSON é "falhou" (houve resposta), nunca "bloqueado"', async () => {
    const f = vi.fn(async () => ocupado());
    vi.stubGlobal('fetch', f); imagens(() => false);
    const r = await conferirCids('bafyA', 'bafyJ');
    expect(r).toEqual({ json: 'falhou', arte: 'falhou', imageBate: null, nome: null, liberaEmissao: false });
    expect(f).toHaveBeenCalledTimes(3);
  });
  it('429 só no JSON e a arte abre: json falhou, arte ok, não libera', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ocupado())); imagens(() => true);
    expect(await conferirCids('bafyA', 'bafyJ')).toMatchObject({ json: 'falhou', arte: 'ok', liberaEmissao: false });
  });
  it('T10-08: duas conferências seguidas do mesmo par pedem URLs de arte DIFERENTES (o navegador não reaproveita o cache)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => JSON_OK()));
    const urls = imagens(() => true);
    await conferirCids('bafyA', 'bafyJ');
    await conferirCids('bafyA', 'bafyJ');
    expect(urls).toHaveLength(2);
    expect(urls[0]).not.toBe(urls[1]);
    urls.forEach((u) => expect(u.startsWith(REDE.gatewaysIpfs[0] + 'bafyA')).toBe(true));
  });
  it('a arte (<img>) tenta os 3 gateways em ordem e para no primeiro que carrega', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => JSON_OK()));
    const urls = imagens((u) => u.startsWith(REDE.gatewaysIpfs[2]));
    expect((await conferirCids('bafyA', 'bafyJ')).arte).toBe('ok');
    expect(urls).toHaveLength(3);
    urls.forEach((u, i) => expect(u.startsWith(REDE.gatewaysIpfs[i] + 'bafyA')).toBe(true)); // prefixo: o sufixo ?conferir= é único por chamada
    urls.length = 0;
    imagens(() => true);
    vi.stubGlobal('Image', class { onload?: () => void; set src(u: string) { urls.push(u); queueMicrotask(() => this.onload?.()); } });
    await conferirCids('bafyA', 'bafyJ');
    expect(urls).toHaveLength(1); // o 1º serviu: não pergunta aos outros
    expect(urls[0].startsWith(REDE.gatewaysIpfs[0] + 'bafyA')).toBe(true);
  });
});

// F7v1 P1-1 (nome) e H1-1/H1-2 (par igual; CID de controle)
describe('conferirCids F7v1', () => {
  const G = ['https://g1/ipfs/', 'https://g2/ipfs/'];
  const resp = (o: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(o), init);
  const imagem = (ok: boolean) => vi.stubGlobal('Image', class {
    onload?: () => void; onerror?: () => void;
    set src(_: string) { queueMicrotask(() => (ok ? this.onload?.() : this.onerror?.())); }
  });
  const chamadasAoControle = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter((c) => String(c[0]).endsWith('bafkqaaa'));
  afterEach(() => vi.unstubAllGlobals());

  it('P1-1: nome = o name do JSON; sem name, ou name que não é texto, ou vazio → null', async () => {
    imagem(true);
    for (const [corpo, esperado] of [[{ name: 'Equipe A', image: 'ipfs://bafyA' }, 'Equipe A'], [{ image: 'ipfs://bafyA' }, null], [{ name: 7, image: 'ipfs://bafyA' }, null], [{ name: '  ', image: 'ipfs://bafyA' }, null]] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => resp(corpo)));
      expect((await conferirCids('bafyA', 'bafyJ', G)).nome, JSON.stringify(corpo)).toBe(esperado);
    }
  });
  it('P1-1: JSON que não abriu → nome null', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 }))); imagem(true);
    expect((await conferirCids('bafyA', 'bafyJ', G)).nome).toBeNull();
  });
  it('H1-1: o mesmo CID nos dois campos → falhou, não libera e 0 chamadas de rede (fetch e imagem)', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const img = vi.fn(); vi.stubGlobal('Image', class { constructor() { img(); } });
    expect(await conferirCids('bafyX', 'bafyX', G)).toEqual({ json: 'falhou', arte: 'falhou', imageBate: null, nome: null, liberaEmissao: false });
    expect(f).not.toHaveBeenCalled();
    expect(img).not.toHaveBeenCalled();
  });
  it('H1-2: o fetch do CID lança (pasta sem CORS) mas o controle responde 429 → "falhou", não "bloqueado"', async () => {
    const f = vi.fn(async (u: string) => { if (u.endsWith('bafkqaaa')) return new Response('', { status: 429 }); throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', f); imagem(false);
    expect(await conferirCids('bafyA', 'bafyJ', G)).toMatchObject({ json: 'falhou', arte: 'falhou', liberaEmissao: false });
    expect(chamadasAoControle(f)).toHaveLength(G.length); // testa o controle nos mesmos gateways
    expect(chamadasAoControle(f)[0][1]).toMatchObject({ redirect: 'manual', cache: 'no-store' });
  });
  it('H1-2: redirecionamento opaco no controle também prova a rede', async () => {
    const opaco = { type: 'opaqueredirect', status: 0 } as Response;
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { if (u.endsWith('bafkqaaa')) return opaco; throw new TypeError('x'); })); imagem(false);
    expect((await conferirCids('bafyA', 'bafyJ', G)).json).toBe('falhou');
  });
  it('H1-2: nem o controle responde (todos lançam) → "bloqueado"', async () => {
    const f = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    vi.stubGlobal('fetch', f); imagem(false);
    expect(await conferirCids('bafyA', 'bafyJ', G)).toMatchObject({ json: 'bloqueado', arte: 'bloqueado', liberaEmissao: false });
    expect(chamadasAoControle(f)).toHaveLength(G.length);
  });
  it('H1-2: arquivo ok → o controle não é pedido (0 chamadas a bafkqaaa)', async () => {
    const f = vi.fn(async () => resp({ name: 'x', image: 'ipfs://bafyA' }));
    vi.stubGlobal('fetch', f); imagem(true);
    await conferirCids('bafyA', 'bafyJ', G);
    expect(chamadasAoControle(f)).toHaveLength(0);
  });
  it('H1-2: gateway que respondeu (429) → o controle não é pedido', async () => {
    const f = vi.fn(async () => new Response('', { status: 429 }));
    vi.stubGlobal('fetch', f); imagem(false);
    await conferirCids('bafyA', 'bafyJ', G);
    expect(chamadasAoControle(f)).toHaveLength(0);
  });
});
