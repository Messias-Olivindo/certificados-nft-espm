// Só para testes: IPFS falso (nenhum teste usa rede real). Troca `fetch` (JSON) e `Image` (arte) globais; desfaça com vi.unstubAllGlobals().
import { vi } from 'vitest';

export interface IpfsFalso {
  json: 'ok' | '404' | '429' | 'rede' | 'pendente'; // pendente = nunca responde (para ver o "conferindo")
  image?: string;                                  // valor do campo image do JSON quando json='ok'
  arte: boolean;                                   // a <img> da arte carrega?
}

export function simularIpfs(o: IpfsFalso) {
  const buscar = vi.fn(async () => {
    if (o.json === 'rede') throw new TypeError('Failed to fetch');
    if (o.json === 'pendente') return new Promise<Response>(() => {});
    if (o.json === '404') return new Response('', { status: 404 });
    if (o.json === '429') return new Response('', { status: 429 });
    return new Response(JSON.stringify({ image: o.image }), { status: 200 });
  });
  const imagens: string[] = [];
  vi.stubGlobal('fetch', buscar);
  vi.stubGlobal('Image', class {
    onload?: () => void; onerror?: () => void;
    set src(url: string) { imagens.push(url); queueMicrotask(() => (o.arte ? this.onload?.() : this.onerror?.())); }
  });
  return { buscar, imagens };
}
