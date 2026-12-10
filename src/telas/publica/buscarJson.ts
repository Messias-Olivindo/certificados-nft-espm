import { REDE } from '../../cadeia/rede';

export const LIMITE_BYTES = 200 * 1024;
const TIMEOUT_MS = 8000;

export type ResultadoBusca =
  | { ok: true; json: unknown }
  | { ok: false; motivo: 'esquema' | 'grande' | 'rede' };

// ipfs://<cid>[/caminho] -> "<cid>[/caminho]"; null se o esquema não é ipfs ou o caminho é suspeito.
export function caminhoIpfs(uri: string): string | null {
  if (!uri.startsWith('ipfs://')) return null;
  const c = uri.slice(7);
  if (!/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/.test(c) || c.split('/').includes('..')) return null;
  return c;
}

export const juntar = (gateway: string, caminho: string) => gateway.replace(/\/+$/, '') + '/' + caminho;

class Grande extends Error {}

async function lerLimitado(r: Response): Promise<string> {
  const declarado = Number(r.headers.get('content-length'));
  if (declarado > LIMITE_BYTES) throw new Grande();
  if (!r.body) {
    const buf = await r.arrayBuffer();
    if (buf.byteLength > LIMITE_BYTES) throw new Grande();
    return new TextDecoder().decode(buf);
  }
  const leitor = r.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > LIMITE_BYTES) { void leitor.cancel(); throw new Grande(); }
    partes.push(value);
  }
  const todo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { todo.set(p, pos); pos += p.byteLength; }
  return new TextDecoder().decode(todo);
}

export async function buscarJson(uri: string, gateways: string[] = REDE.gatewaysIpfs): Promise<ResultadoBusca> {
  const caminho = caminhoIpfs(uri);
  if (caminho === null) return { ok: false, motivo: 'esquema' };
  for (const g of gateways) {
    try {
      const r = await fetch(juntar(g, caminho), { signal: AbortSignal.timeout(TIMEOUT_MS), referrerPolicy: 'no-referrer' });
      if (!r.ok) continue;
      return { ok: true, json: JSON.parse(await lerLimitado(r)) };
    } catch (e) {
      if (e instanceof Grande) return { ok: false, motivo: 'grande' };
      // falha, timeout ou JSON inválido: tenta o próximo gateway
    }
  }
  return { ok: false, motivo: 'rede' };
}
