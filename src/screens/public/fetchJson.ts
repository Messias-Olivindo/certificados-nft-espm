import { NETWORK } from '../../chain/network';

export const LIMIT_BYTES = 200 * 1024;
const TIMEOUT_MS = 8000;

export type SearchResult =
  | { ok: true; json: unknown }
  | { ok: false; motivo: 'esquema' | 'grande' | 'rede' };

// ipfs://<cid>[/caminho] -> "<cid>[/caminho]"; null se o esquema não é ipfs ou o caminho é suspeito.
export function pathIpfs(uri: string): string | null {
  if (!uri.startsWith('ipfs://')) return null;
  const c = uri.slice(7);
  if (!/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/.test(c) || c.split('/').includes('..')) return null;
  return c;
}

export const join = (gateway: string, path: string) => gateway.replace(/\/+$/, '') + '/' + path;

class Large extends Error {}

async function readLimited(r: Response): Promise<string> {
  const declared = Number(r.headers.get('content-length'));
  if (declared > LIMIT_BYTES) throw new Large();
  if (!r.body) {
    const buf = await r.arrayBuffer();
    if (buf.byteLength > LIMIT_BYTES) throw new Large();
    return new TextDecoder().decode(buf);
  }
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > LIMIT_BYTES) { void reader.cancel(); throw new Large(); }
    parts.push(value);
  }
  const all = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { all.set(p, pos); pos += p.byteLength; }
  return new TextDecoder().decode(all);
}

export async function fetchJson(uri: string, gateways: string[] = NETWORK.gatewaysIpfs): Promise<SearchResult> {
  const path = pathIpfs(uri);
  if (path === null) return { ok: false, motivo: 'esquema' };
  for (const g of gateways) {
    try {
      const r = await fetch(join(g, path), { signal: AbortSignal.timeout(TIMEOUT_MS), referrerPolicy: 'no-referrer' });
      if (!r.ok) continue;
      return { ok: true, json: JSON.parse(await readLimited(r)) };
    } catch (e) {
      if (e instanceof Large) return { ok: false, motivo: 'grande' };
      // falha, timeout ou JSON inválido: tenta o próximo gateway
    }
  }
  return { ok: false, motivo: 'rede' };
}
