// Só para testes: IPFS falso (nenhum teste usa rede real). Troca `fetch` (JSON) e `Image` (arte) globais; desfaça com vi.unstubAllGlobals().
import { vi } from 'vitest';

export interface IpfsFake {
  json: 'ok' | '404' | '429' | 'rede' | 'pendente'; // pendente = nunca responde (para ver o "conferindo")
  image?: string;                                  // valor do campo image do JSON quando json='ok'
  nome?: string;                                   // valor do campo name do JSON quando json='ok'
  arte: boolean;                                   // a <img> da arte carrega?
}

// `cacheNavegador` (opcional, partilhado entre chamadas): imita o cache de imagens do navegador — URL que já carregou
// antes carrega de novo, sem "pedir nada", mesmo que agora `arte` seja false. Sem ele nada muda.
export function simulateIpfs(o: IpfsFake, browserCache?: Set<string>) {
  const fetch = vi.fn(async () => {
    if (o.json === 'rede') throw new TypeError('Failed to fetch');
    if (o.json === 'pendente') return new Promise<Response>(() => {});
    if (o.json === '404') return new Response('', { status: 404 });
    if (o.json === '429') return new Response('', { status: 429 });
    return new Response(JSON.stringify({ name: o.nome, image: o.image }), { status: 200 });
  });
  const images: string[] = [];
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('Image', class {
    onload?: () => void; onerror?: () => void;
    set src(url: string) {
      images.push(url);
      const open = o.arte || !!browserCache?.has(url);
      if (o.arte) browserCache?.add(url);
      queueMicrotask(() => (open ? this.onload?.() : this.onerror?.()));
    }
  });
  return { buscar: fetch, imagens: images };
}
