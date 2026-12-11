// POST /api/ipfs (função Vercel, Node, formato Web padrão). Guarda o JWT do Pinata; o navegador manda só texto + arte.
// O servidor refaz o SVG e o JSON (nunca aceita SVG pronto) e sobe os dois, públicos, pelo endpoint LEGADO pinFileToIPFS.
// Nada é logado: nem JWT, nem código da turma, nem arte, nem corpo do Pinata.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { ErroIpfs, RespostaIpfs } from '../src/contracts/certificado';
import {
  LIMITES, PINATA_ORCAMENTO_MS, classificarErroPinata, lerArte, montarJson, montarSvg, prazoEncerrado, procurarDadoPessoal,
  validarPedido,
} from '../src/certificado/index.ts';

const PINATA_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS';
const CID = /^[A-Za-z0-9]{1,128}$/;

const STATUS: ReadonlyMap<'ok' | ErroIpfs, number> = new Map<'ok' | ErroIpfs, number>([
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

const DETALHE: ReadonlyMap<ErroIpfs, string> = new Map<ErroIpfs, string>([
  ['codigo-invalido', 'Código da turma incorreto. Confira o código com o professor.'],
  ['envio-encerrado', 'O prazo para gerar certificados terminou.'],
  ['arte-invalida', 'A arte precisa ser uma imagem PNG ou JPG.'],
  ['arte-grande', 'A arte passa de 1 MB. Use uma imagem menor.'],
  ['dado-pessoal', 'O certificado é público: não coloque dado de aluno.'],
  ['campos-invalidos', 'O pedido veio em formato inválido.'],
  ['limite-atingido', 'O limite de envios da turma acabou. Avise o professor; você ainda pode colar os códigos (CID) à mão.'],
  ['pinata-falhou', 'O serviço de arquivos não respondeu. Tente de novo em alguns minutos.'],
]);

function responder(r: RespostaIpfs, status = STATUS.get(r.ok ? 'ok' : r.erro) ?? 500): Response {
  return new Response(JSON.stringify(r), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function erro(e: ErroIpfs, detalhe = DETALHE.get(e) ?? '', campoId?: string): Response {
  return responder(campoId === undefined ? { ok: false, erro: e, detalhe } : { ok: false, erro: e, detalhe, campoId });
}

// Tempo constante: compara os SHA-256 (sempre 32 bytes; tamanhos diferentes não lançam).
function mesmoCodigo(recebido: string, esperado: string): boolean {
  const h = (s: string) => createHash('sha256').update(s, 'utf8').digest();
  return timingSafeEqual(h(recebido), h(esperado));
}

type Subida = { ok: true; cid: string } | { ok: false; erro: 'limite-atingido' | 'pinata-falhou' };

// Rejeita quando o sinal aborta: põe a leitura do corpo sob o mesmo orçamento do fetch.
function quandoAbortar(sinal: AbortSignal): Promise<never> {
  return new Promise((_, rejeitar) => {
    if (sinal.aborted) rejeitar(sinal.reason);
    else sinal.addEventListener('abort', () => rejeitar(sinal.reason), { once: true });
  });
}

// `sinal` é o orçamento compartilhado pelos 2 uploads: estourou (TimeoutError) → cai no catch → pinata-falhou.
async function subir(jwt: string, conteudo: string, arquivo: string, tipo: string, sinal: AbortSignal): Promise<Subida> {
  const form = new FormData();
  form.append('file', new Blob([conteudo], { type: tipo }), arquivo);
  form.append('pinataOptions', JSON.stringify({ cidVersion: 1 }));
  try {
    const r = await fetch(PINATA_URL, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form, signal: sinal });
    if (!r.ok) return { ok: false, erro: classificarErroPinata(r.status) }; // corpo do erro nunca é lido
    const dados: unknown = await Promise.race([r.json(), quandoAbortar(sinal)]);
    const cid = typeof dados === 'object' && dados !== null ? (dados as { IpfsHash?: unknown }).IpfsHash : undefined;
    return typeof cid === 'string' && CID.test(cid) ? { ok: true, cid } : { ok: false, erro: 'pinata-falhou' };
  } catch {
    return { ok: false, erro: 'pinata-falhou' };
  }
}

// Variável de ambiente sem espaço/quebra de linha nas pontas; vazia depois do trim = ausente.
// ("fake-jwt\n" quebraria o header Authorization; "seg-12345\n" daria 401 para todos; "2026-12-14\n" fecharia o envio.)
const env = (nome: 'ATE' | 'CODIGO_TURMA' | 'PINATA_JWT') => process.env[nome]?.trim() || undefined;

// Ordem (CTO decidiu 20:36, decisoes.md T07-35): código → prazo → forma/limites → arte → dado pessoal → Pinata.
// Quem não tem o código não aprende prazo, limite nem regra de dado pessoal.
export async function POST(req: Request): Promise<Response> {
  const bruto = await req.text().catch(() => '');
  let corpo: unknown = null;
  try {
    corpo = JSON.parse(bruto);
  } catch {
    // corpo que não é JSON (ou ilegível) = código ausente
  }

  const esperado = env('CODIGO_TURMA');
  const recebido = typeof corpo === 'object' && corpo !== null ? (corpo as { codigoTurma?: unknown }).codigoTurma : undefined;
  if (!esperado || !mesmoCodigo(typeof recebido === 'string' ? recebido : '', esperado)) return erro('codigo-invalido');

  if (prazoEncerrado(env('ATE'), Date.now())) return erro('envio-encerrado');

  if (bruto.length > LIMITES.corpo) return erro('arte-grande');
  const v = validarPedido(corpo);
  if (!v.ok) return erro('campos-invalidos', v.detalhe, v.campoId);
  const pedido = v.pedido;

  if (pedido.fundo.tipo === 'arte') {
    const arte = lerArte(pedido.fundo.base64);
    if (!arte.ok) return erro(arte.erro);
  }

  const pessoal = procurarDadoPessoal(pedido.campos, pedido.nome, pedido.descricao);
  if (pessoal) return erro('dado-pessoal', pessoal.motivo, pessoal.campoId);

  const jwt = env('PINATA_JWT');
  if (!jwt) return erro('pinata-falhou');

  let svg: string;
  try {
    svg = montarSvg(pedido.fundo, pedido.campos); // lança se a arte não for PNG/JPEG canônico; lerArte já barrou, aqui é defesa
  } catch {
    return erro('arte-invalida');
  }

  const sinal = AbortSignal.timeout(PINATA_ORCAMENTO_MS);
  const arte = await subir(jwt, svg, 'certificado.svg', 'image/svg+xml', sinal);
  if (!arte.ok) return erro(arte.erro);
  const json = await subir(jwt, JSON.stringify(montarJson(pedido, arte.cid)), 'certificado.json', 'application/json', sinal);
  if (!json.ok) return erro(json.erro);
  return responder({ ok: true, cidArte: arte.cid, cidJson: json.cid });
}

const soPost = async () => responder({ ok: false, erro: 'campos-invalidos', detalhe: 'Use POST.' }, 405);
export const GET = soPost;
export const PUT = soPost;
export const PATCH = soPost;
export const DELETE = soPost;
