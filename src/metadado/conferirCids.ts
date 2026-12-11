import { REDE } from '../cadeia/rede';
import type { ConferenciaCids, EstadoGateway } from '../contracts/tipos';

const TIMEOUT_MS = 8000;
const MAX_JSON = 200 * 1024;
const MAX_GATEWAYS = 3;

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
  if (lista.length === 0) return { json: 'bloqueado', arte: 'bloqueado', imageBate: null, liberaEmissao: false };
  const [achado, arteOk] = await Promise.all([abrirJson(cidJson, lista), abrirArte(cidArte, lista)]);
  // <img> não distingue "bloqueado" de "não é imagem": só vale bloqueado se o JSON também não saiu da rede.
  const arte: EstadoGateway = arteOk ? 'ok' : achado.estado === 'bloqueado' ? 'bloqueado' : 'falhou';
  const imageBate = achado.estado === 'ok' ? (achado.json as { image?: unknown }).image === `ipfs://${cidArte}` : null;
  return { json: achado.estado, arte, imageBate, liberaEmissao: achado.estado === 'ok' && arte === 'ok' && imageBate === true };
}
