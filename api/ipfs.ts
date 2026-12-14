// POST /api/ipfs (função Vercel, Node, formato Web padrão). Guarda o JWT do Pinata; o navegador manda só texto + arte.
// O servidor refaz o SVG e o JSON (nunca aceita SVG pronto) e sobe os dois, públicos, pelo endpoint LEGADO pinFileToIPFS.
// Nada é logado: nem JWT, nem código da turma, nem arte, nem corpo do Pinata.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { IpfsError, IpfsResponse } from '../src/contracts/certificate';
import {
  LIMITS, PINATA_BUDGET_MS, classifyErrorPinata, readArtwork, buildJson, buildSvg, deadlineClosed, findDataPersonal,
  validateRequest,
} from '../src/certificate/index.ts';

const PINATA_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS';
const CID = /^[A-Za-z0-9]{1,128}$/;

const STATUS: ReadonlyMap<'ok' | IpfsError, number> = new Map<'ok' | IpfsError, number>([
  ['ok', 200],
  ['codigo-invalido', 401],
  ['envio-encerrado', 403],
  ['arte-invalida', 400],
  ['arte-grande', 413],
  ['dado-pessoal', 422],
  ['campos-invalidos', 400],
  ['limite-atingido', 502], // contrato: 4xx erro do aluno / 502 Pinata (contracts/certificado.ts:40)
  ['pinata-falhou', 502],
]);

const DETAIL: ReadonlyMap<IpfsError, string> = new Map<IpfsError, string>([
  ['codigo-invalido', 'Código da turma incorreto. Confira o código com o professor.'],
  ['envio-encerrado', 'O prazo para gerar certificados terminou.'],
  ['arte-invalida', 'A arte precisa ser uma imagem PNG ou JPG.'],
  ['arte-grande', 'A arte passa de 1 MB. Use uma imagem menor.'],
  ['dado-pessoal', 'O certificado é público: não coloque dado de aluno.'],
  ['campos-invalidos', 'O pedido veio em formato inválido.'],
  ['limite-atingido', 'O limite de envios da turma acabou. Avise o professor; você ainda pode colar os códigos (CID) à mão.'],
  ['pinata-falhou', 'O serviço de arquivos não respondeu. Tente de novo em alguns minutos.'],
]);

function responder(r: IpfsResponse, status = STATUS.get(r.ok ? 'ok' : r.erro) ?? 500): Response {
  return new Response(JSON.stringify(r), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function error(e: IpfsError, detail = DETAIL.get(e) ?? '', fieldId?: string): Response {
  return responder(fieldId === undefined ? { ok: false, erro: e, detalhe: detail } : { ok: false, erro: e, detalhe: detail, campoId: fieldId });
}

// Tempo constante: compara os SHA-256 (sempre 32 bytes; tamanhos diferentes não lançam).
function sameCode(recebido: string, expected: string): boolean {
  const h = (s: string) => createHash('sha256').update(s, 'utf8').digest();
  return timingSafeEqual(h(recebido), h(expected));
}

type Subida = { ok: true; cid: string } | { ok: false; erro: 'limite-atingido' | 'pinata-falhou' };

// Rejeita quando o sinal aborta: põe a leitura do corpo sob o mesmo orçamento do fetch.
function quandoAbortar(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

// `sinal` é o orçamento compartilhado pelos 2 uploads: estourou (TimeoutError) → cai no catch → pinata-falhou.
async function start(jwt: string, content: string, file: string, type: string, signal: AbortSignal): Promise<Subida> {
  const form = new FormData();
  form.append('file', new Blob([content], { type }), file);
  form.append('pinataOptions', JSON.stringify({ cidVersion: 1 }));
  try {
    const r = await fetch(PINATA_URL, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form, signal });
    if (!r.ok) return { ok: false, erro: classifyErrorPinata(r.status) }; // corpo do erro nunca é lido
    const data: unknown = await Promise.race([r.json(), quandoAbortar(signal)]);
    const cid = typeof data === 'object' && data !== null ? (data as { IpfsHash?: unknown }).IpfsHash : undefined;
    return typeof cid === 'string' && CID.test(cid) ? { ok: true, cid } : { ok: false, erro: 'pinata-falhou' };
  } catch {
    return { ok: false, erro: 'pinata-falhou' };
  }
}

// Variável de ambiente sem espaço/quebra de linha nas pontas; vazia depois do trim = ausente.
// ("fake-jwt\n" quebraria o header Authorization; "seg-12345\n" daria 401 para todos; "2026-12-14\n" fecharia o envio.)
const env = (name: 'ATE' | 'CODIGO_TURMA' | 'PINATA_JWT') => process.env[name]?.trim() || undefined;

// Ordem (CTO decidiu 20:36, decisoes.md T07-35): código → prazo → forma/limites → arte → dado pessoal → Pinata.
// Quem não tem o código não aprende prazo, limite nem regra de dado pessoal.
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text().catch(() => '');
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // corpo que não é JSON (ou ilegível) = código ausente
  }

  const expected = env('CODIGO_TURMA');
  const recebido = typeof body === 'object' && body !== null ? (body as { codigoTurma?: unknown }).codigoTurma : undefined;
  if (!expected || !sameCode(typeof recebido === 'string' ? recebido : '', expected)) return error('codigo-invalido');

  if (deadlineClosed(env('ATE'), Date.now())) return error('envio-encerrado');

  if (raw.length > LIMITS.corpo) return error('arte-grande');
  const v = validateRequest(body);
  if (!v.ok) return error('campos-invalidos', v.detalhe, v.campoId);
  const request = v.pedido;

  if (request.fundo.tipo === 'arte') {
    const artwork = readArtwork(request.fundo.base64);
    if (!artwork.ok) return error(artwork.erro);
  }

  const personal = findDataPersonal(request.campos, request.nome, request.descricao);
  if (personal) return error('dado-pessoal', personal.motivo, personal.campoId);

  const jwt = env('PINATA_JWT');
  if (!jwt) return error('pinata-falhou');

  let svg: string;
  try {
    svg = buildSvg(request.fundo, request.campos); // lança se a arte não for PNG/JPEG canônico; lerArte já barrou, aqui é defesa
  } catch {
    return error('arte-invalida');
  }

  const signal = AbortSignal.timeout(PINATA_BUDGET_MS);
  const artwork = await start(jwt, svg, 'certificado.svg', 'image/svg+xml', signal);
  if (!artwork.ok) return error(artwork.erro);
  const json = await start(jwt, JSON.stringify(buildJson(request, artwork.cid)), 'certificado.json', 'application/json', signal);
  if (!json.ok) return error(json.erro);
  return responder({ ok: true, cidArte: artwork.cid, cidJson: json.cid });
}

const onlyPost = async () => responder({ ok: false, erro: 'campos-invalidos', detalhe: 'Use POST.' }, 405);
export const GET = onlyPost;
export const PUT = onlyPost;
export const PATCH = onlyPost;
export const DELETE = onlyPost;
