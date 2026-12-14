import { NETWORK } from '../chain/network';
import type { CidsVerification, GatewayState } from '../contracts/types';

const TIMEOUT_MS = 8000;
const MAX_JSON = 200 * 1024;
const MAX_GATEWAYS = 3;
const CID_CONTROL = 'bafkqaaa'; // CID embutido (vazio): os gateways o servem sem buscar na rede IPFS; só prova que a rede alcança o gateway

type Finding = { estado: GatewayState; json?: unknown };

async function openJson(cid: string, gateways: string[]): Promise<Finding> {
  let replied = false;
  for (const g of gateways) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(g + cid, { signal: controller.signal, cache: 'no-store' }); // sem cache HTTP: a conferência precisa de uma resposta de agora
      replied = true;
      if (!res.ok) continue; // este gateway não achou; tenta o próximo
      if (Number(res.headers.get('content-length') ?? 0) > MAX_JSON) return { estado: 'falhou' };
      const text = await res.text(); // shortcut: lê o corpo todo; o timeout de 8 s limita arquivo gigante
      if (text.length > MAX_JSON) return { estado: 'falhou' };
      try {
        const json = JSON.parse(text);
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
  return { estado: replied ? 'falhou' : 'bloqueado' };
}

// Alguma resposta HTTP (qualquer status, inclusive redirecionamento opaco) = a rede alcança o gateway. Só exceção/timeout em todos = rede bloqueada.
async function networkReaches(gateways: string[]): Promise<boolean> {
  const tries = async (g: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      await fetch(g + CID_CONTROL, { signal: controller.signal, cache: 'no-store', redirect: 'manual' });
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
  return (await Promise.all(gateways.map(tries))).some(Boolean);
}

// <img> sem CORS: só onload/onerror. Nunca fetch.
function loadImage(url: string): Promise<boolean> {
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
let counter = 0;
const urlUnique = (g: string, cid: string) => `${g}${cid}?conferir=${Date.now()}-${counter++}`;

async function openArtwork(cid: string, gateways: string[]): Promise<boolean> {
  for (const g of gateways) if (await loadImage(urlUnique(g, cid))) return true;
  return false;
}

export async function verifyCids(
  cidArtwork: string,
  cidJson: string,
  gateways: string[] = NETWORK.gatewaysIpfs,
): Promise<CidsVerification> {
  const list = gateways.slice(0, MAX_GATEWAYS);
  if (list.length === 0) return { json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false };
  // Par igual (F7v1 H1-1): arte e informações são arquivos diferentes; nem vai à rede e nunca oferece a caixa do celular.
  if (cidArtwork === cidJson) return { json: 'falhou', arte: 'falhou', imageBate: null, nome: null, liberaEmissao: false };
  const [finding0, artworkOk] = await Promise.all([openJson(cidJson, list), openArtwork(cidArtwork, list)]);
  // F7v1 H1-2: "bloqueado" só com a rede bloqueada de verdade. Erro sem CORS (ex.: 429 de uma pasta) também lança no fetch; o CID de controle desempata.
  const finding: Finding = finding0.estado === 'bloqueado' && (await networkReaches(list)) ? { estado: 'falhou' } : finding0;
  // <img> não distingue "bloqueado" de "não é imagem": só vale bloqueado se o JSON também não saiu da rede.
  const artwork: GatewayState = artworkOk ? 'ok' : finding.estado === 'bloqueado' ? 'bloqueado' : 'falhou';
  const imageMatches = finding.estado === 'ok' ? (finding.json as { image?: unknown }).image === `ipfs://${cidArtwork}` : null;
  const jsonName = finding.estado === 'ok' ? (finding.json as { name?: unknown }).name : undefined;
  const name = typeof jsonName === 'string' && jsonName.trim() ? jsonName : null;
  return { json: finding.estado, arte: artwork, imageBate: imageMatches, nome: name, liberaEmissao: finding.estado === 'ok' && artwork === 'ok' && imageMatches === true };
}
