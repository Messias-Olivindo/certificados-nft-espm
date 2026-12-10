// POST /api/ipfs (função Vercel, Node, formato Web padrão). Guarda o JWT do Pinata; o navegador manda só texto + arte.
// O servidor refaz o SVG e o JSON (nunca aceita SVG pronto) e sobe os dois, públicos, pelo endpoint LEGADO pinFileToIPFS.
// Nada é logado: nem JWT, nem código da turma, nem arte, nem corpo do Pinata.
import { createHash, timingSafeEqual } from 'node:crypto';
import type { ErroIpfs, RespostaIpfs } from '../src/contracts/certificado';
import {
  LIMITES, classificarErroPinata, lerArte, montarJson, montarSvg, prazoEncerrado, procurarDadoPessoal, validarPedido,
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
  ['limite-atingido', 429],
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

async function subir(jwt: string, conteudo: string, arquivo: string, tipo: string): Promise<Subida> {
  const form = new FormData();
  form.append('file', new Blob([conteudo], { type: tipo }), arquivo);
  form.append('pinataOptions', JSON.stringify({ cidVersion: 1 }));
  try {
    const r = await fetch(PINATA_URL, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form });
    if (!r.ok) return { ok: false, erro: classificarErroPinata(r.status, await r.text().catch(() => '')) };
    const dados: unknown = await r.json();
    const cid = typeof dados === 'object' && dados !== null ? (dados as { IpfsHash?: unknown }).IpfsHash : undefined;
    return typeof cid === 'string' && CID.test(cid) ? { ok: true, cid } : { ok: false, erro: 'pinata-falhou' };
  } catch {
    return { ok: false, erro: 'pinata-falhou' };
  }
}

export async function POST(req: Request): Promise<Response> {
  const bruto = await req.text().catch(() => null);
  if (bruto === null) return erro('campos-invalidos');
  if (bruto.length > LIMITES.corpo) return erro('arte-grande');
  let corpo: unknown;
  try {
    corpo = JSON.parse(bruto);
  } catch {
    return erro('campos-invalidos');
  }

  const esperado = process.env.CODIGO_TURMA;
  if (!esperado) return erro('codigo-invalido');
  const recebido = typeof corpo === 'object' && corpo !== null ? (corpo as { codigoTurma?: unknown }).codigoTurma : undefined;
  if (!mesmoCodigo(typeof recebido === 'string' ? recebido : '', esperado)) return erro('codigo-invalido');

  if (prazoEncerrado(process.env.ATE, Date.now())) return erro('envio-encerrado');

  const v = validarPedido(corpo);
  if (!v.ok) return erro('campos-invalidos', v.detalhe, v.campoId);
  const pedido = v.pedido;

  if (pedido.fundo.tipo === 'arte') {
    const arte = lerArte(pedido.fundo.base64);
    if (!arte.ok) return erro(arte.erro);
  }

  const pessoal = procurarDadoPessoal(pedido.campos, pedido.nome, pedido.descricao);
  if (pessoal) return erro('dado-pessoal', pessoal.motivo, pessoal.campoId);

  const jwt = process.env.PINATA_JWT;
  if (!jwt) return erro('pinata-falhou');

  const arte = await subir(jwt, montarSvg(pedido.fundo, pedido.campos), 'certificado.svg', 'image/svg+xml');
  if (!arte.ok) return erro(arte.erro);
  const json = await subir(jwt, JSON.stringify(montarJson(pedido, arte.cid)), 'certificado.json', 'application/json');
  if (!json.ok) return erro(json.erro);
  return responder({ ok: true, cidArte: arte.cid, cidJson: json.cid });
}

const soPost = async () => responder({ ok: false, erro: 'campos-invalidos', detalhe: 'Use POST.' }, 405);
export const GET = soPost;
export const PUT = soPost;
export const PATCH = soPost;
export const DELETE = soPost;
