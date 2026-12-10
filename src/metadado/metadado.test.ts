// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('CIDs colados', () => {
  it('atalho com só um CID não avança e diz qual falta', () => {
    expect(validarCids('bafyarte', '').ok).toBe(false);
    expect(validarCids('bafyarte', '').mensagem).toMatch(/JSON/);
    expect(validarCids('', 'bafyjson').mensagem).toMatch(/arte/);
    expect(validarCids('bafyarte', 'bafyjson').ok).toBe(true);
  });
  it('formato impossível avisa', () => {
    for (const c of ['', '  ', 'abc123', 'bafy abc', 'ipfs://bafyabc', 'bafy/../x']) expect(validarCid(c)).not.toBeNull();
    expect(validarCid('QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG')).toBeNull();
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
    expect(await conferirCids('bafyA', 'bafyJ', G)).toEqual({ json: 'ok', arte: 'ok', imageBate: true, liberaEmissao: true });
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
    expect(await conferirCids('bafyA', 'bafyJ', G)).toEqual({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, liberaEmissao: false });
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
