// Só para testes: IPFS falso (nenhum teste usa rede real). Troca `fetch` (JSON) e `Image` (arte) globais; desfaça com vi.unstubAllGlobals().
import { vi } from 'vitest';

export interface IpfsFalso {
  json: 'ok' | '404' | '429' | 'rede' | 'pendente'; // pendente = nunca responde (para ver o "conferindo")
  image?: string;                                  // valor do campo image do JSON quando json='ok'
  nome?: string;                                   // valor do campo name do JSON quando json='ok'
  arte: boolean;                                   // a <img> da arte carrega?
}

// `cacheNavegador` (opcional, partilhado entre chamadas): imita o cache de imagens do navegador — URL que já carregou
// antes carrega de novo, sem "pedir nada", mesmo que agora `arte` seja false. Sem ele nada muda.
export function simularIpfs(o: IpfsFalso, cacheNavegador?: Set<string>) {
  const buscar = vi.fn(async () => {
    if (o.json === 'rede') throw new TypeError('Failed to fetch');
    if (o.json === 'pendente') return new Promise<Response>(() => {});
    if (o.json === '404') return new Response('', { status: 404 });
    if (o.json === '429') return new Response('', { status: 429 });
    return new Response(JSON.stringify({ name: o.nome, image: o.image }), { status: 200 });
  });
  const imagens: string[] = [];
  vi.stubGlobal('fetch', buscar);
  vi.stubGlobal('Image', class {
    onload?: () => void; onerror?: () => void;
    set src(url: string) {
      imagens.push(url);
      const abre = o.arte || !!cacheNavegador?.has(url);
      if (o.arte) cacheNavegador?.add(url);
      queueMicrotask(() => (abre ? this.onload?.() : this.onerror?.()));
    }
  });
  return { buscar, imagens };
}
