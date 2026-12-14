import { afterEach, expect, it, vi } from 'vitest';
import { fetchJson, LIMIT_BYTES } from './fetchJson';

afterEach(() => vi.unstubAllGlobals());
const G = ['https://g1.test/ipfs/', 'https://g2.test/ipfs'];
const resp = (body: string, ok = true) => new Response(body, { status: ok ? 200 : 500 });

it('JSON pequeno -> ok', async () => {
  const f = vi.fn().mockResolvedValue(resp('{"name":"x"}'));
  vi.stubGlobal('fetch', f);
  expect(await fetchJson('ipfs://bafy/meta.json', G)).toEqual({ ok: true, json: { name: 'x' } });
  expect(f.mock.calls[0][0]).toBe('https://g1.test/ipfs/bafy/meta.json');
});
it('corpo > 200 KB -> recusa e não tenta o próximo', async () => {
  const f = vi.fn().mockImplementation(async () => resp('"' + 'a'.repeat(LIMIT_BYTES) + '"'));
  vi.stubGlobal('fetch', f);
  expect(await fetchJson('ipfs://bafy', G)).toEqual({ ok: false, motivo: 'grande' });
  expect(f).toHaveBeenCalledTimes(1);
});
it('primeiro gateway falha, segundo responde -> ok', async () => {
  const f = vi.fn().mockRejectedValueOnce(new Error('rede')).mockResolvedValueOnce(resp('{"a":1}'));
  vi.stubGlobal('fetch', f);
  expect(await fetchJson('ipfs://bafy', G)).toEqual({ ok: true, json: { a: 1 } });
  expect(f.mock.calls[1][0]).toBe('https://g2.test/ipfs/bafy');
});
it('todos falham / lista vazia -> erro de rede', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(resp('', false)));
  expect(await fetchJson('ipfs://bafy', G)).toEqual({ ok: false, motivo: 'rede' });
  expect(await fetchJson('ipfs://bafy', [])).toEqual({ ok: false, motivo: 'rede' });
});
it('esquema não ipfs ou caminho suspeito -> sem buscar', async () => {
  const f = vi.fn();
  vi.stubGlobal('fetch', f);
  for (const u of ['https://x.test/a.json', 'javascript:alert(1)', 'ipfs://../x', 'ipfs://bafy?x=1'])
    expect(await fetchJson(u, G)).toEqual({ ok: false, motivo: 'esquema' });
  expect(f).not.toHaveBeenCalled();
});
