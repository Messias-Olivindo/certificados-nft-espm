import { REDE } from '../cadeia/rede';
import type { ConferenciaCids, EstadoGateway } from '../contracts/tipos';

const TIMEOUT_MS = 8000;
const MAX_JSON = 200 * 1024;
const MAX_GATEWAYS = 3;
const CID_CONTROLE = 'bafkqaaa'; // CID embutido (vazio): os gateways o servem sem buscar na rede IPFS; só prova que a rede alcança o gateway

type Achado = { estado: EstadoGateway; json?: unknown };

async function abrirJson(cid: string, gateways: string[]): Promise<Achado> {
  let respondeu = false;
  for (const g of gateways) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(g + cid, { signal: ctl.signal, cache: 'no-store' }); // sem cache HTTP: a conferência precisa de uma resposta de agora
      respondeu = true;
      if (!res.ok) continue; // este gateway não achou; tenta o próximo
      if (Number(res.headers.get('content-length') ?? 0) > MAX_JSON) return { estado: 'falhou' };
      const texto = await res.text(); // shortcut: lê o corpo todo; o timeout de 8 s limita arquivo gigante
      if (texto.length > MAX_JSON) return { estado: 'falhou' };
      try {
        const json = JSON.parse(texto);
        return json && typeof json === 'object' ? { estado: 'ok', json } : { estado: 'falhou' };
      } catch {
        return { estado: 'falhou' };
      }
    } catch {
      // erro de rede ou timeout: tenta o próximo
    } finally {
      clearTimeout(timer);
    }
  }
  return { estado: respondeu ? 'falhou' : 'bloqueado' };
}

// Alguma resposta HTTP (qualquer status, inclusive redirecionamento opaco) = a rede alcança o gateway. Só exceção/timeout em todos = rede bloqueada.
async function redeAlcanca(gateways: string[]): Promise<boolean> {
  const tenta = async (g: string) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      await fetch(g + CID_CONTROLE, { signal: ctl.signal, cache: 'no-store', redirect: 'manual' });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
  return (await Promise.all(gateways.map(tenta))).some(Boolean);
}

// <img> sem CORS: só onload/onerror. Nunca fetch.
function carregarImagem(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), TIMEOUT_MS);
    img.onload = () => { clearTimeout(timer); resolve(true); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = url;
  });
}

// Cada conferência pede uma URL única: sem isso o navegador devolve a imagem do cache em memória, sem nenhuma requisição,
// e uma arte que sumiu do gateway apareceria como "abriu". O gateway ignora o parâmetro.
let contador = 0;
const urlUnica = (g: string, cid: string) => `${g}${cid}?conferir=${Date.now()}-${contador++}`;

async function abrirArte(cid: string, gateways: string[]): Promise<boolean> {
  for (const g of gateways) if (await carregarImagem(urlUnica(g, cid))) return true;
  return false;
}

export async function conferirCids(
  cidArte: string,
  cidJson: string,
  gateways: string[] = REDE.gatewaysIpfs,
): Promise<ConferenciaCids> {
  const lista = gateways.slice(0, MAX_GATEWAYS);
  if (lista.length === 0) return { json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false };
  // Par igual (F7v1 H1-1): arte e informações são arquivos diferentes; nem vai à rede e nunca oferece a caixa do celular.
  if (cidArte === cidJson) return { json: 'falhou', arte: 'falhou', imageBate: null, nome: null, liberaEmissao: false };
  const [achado0, arteOk] = await Promise.all([abrirJson(cidJson, lista), abrirArte(cidArte, lista)]);
  // F7v1 H1-2: "bloqueado" só com a rede bloqueada de verdade. Erro sem CORS (ex.: 429 de uma pasta) também lança no fetch; o CID de controle desempata.
  const achado: Achado = achado0.estado === 'bloqueado' && (await redeAlcanca(lista)) ? { estado: 'falhou' } : achado0;
  // <img> não distingue "bloqueado" de "não é imagem": só vale bloqueado se o JSON também não saiu da rede.
  const arte: EstadoGateway = arteOk ? 'ok' : achado.estado === 'bloqueado' ? 'bloqueado' : 'falhou';
  const imageBate = achado.estado === 'ok' ? (achado.json as { image?: unknown }).image === `ipfs://${cidArte}` : null;
  const name = achado.estado === 'ok' ? (achado.json as { name?: unknown }).name : undefined;
  const nome = typeof name === 'string' && name.trim() ? name : null;
  return { json: achado.estado, arte, imageBate, nome, liberaEmissao: achado.estado === 'ok' && arte === 'ok' && imageBate === true };
}
