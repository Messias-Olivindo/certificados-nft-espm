// Pedido do aluno: validação inteira (o corpo chega como unknown), dado pessoal e o JSON do certificado.
import type { Field, Background, IpfsRequest } from '../contracts/certificate';
import type * as Contract from '../contracts/certificate';
import {
  COLORS, ID_FIELD, LIMITS, REASON_LABEL, PATTERNS_DATA_PERSONAL, LABEL_TRANSFERABLE, SIZES,
  normalizeForCheck, labelBanned, labelReserved,
} from './rules.ts';

export type RequestResult =
  | { ok: true; pedido: IpfsRequest }
  | { ok: false; erro: 'campos-invalidos'; detalhe: string; campoId?: string };

const refusal = (detail: string, fieldId?: string): RequestResult =>
  fieldId === undefined ? { ok: false, erro: 'campos-invalidos', detalhe: detail } : { ok: false, erro: 'campos-invalidos', detalhe: detail, campoId: fieldId };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number, min = 0): v is string => typeof v === 'string' && v.length <= max && v.trim().length >= min;
const position = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= LIMITS.posicaoMin && v <= LIMITS.posicaoMax;

function validateField(c: unknown, seen: Set<string>): Field | RequestResult {
  if (!isObject(c)) return refusal('Uma das informações veio em formato inválido.');
  const { id } = c;
  if (typeof id !== 'string' || !ID_FIELD.test(id)) return refusal('Uma das informações veio com identificador inválido.');
  if (seen.has(id)) return refusal('Há duas informações com o mesmo identificador.', id);
  seen.add(id);
  if (!text(c.rotulo, LIMITS.rotulo, 1))
    return refusal(`O nome da informação precisa ter de 1 a ${LIMITS.rotulo} caracteres.`, id);
  if (labelReserved(c.rotulo))
    return refusal('“Transferível” é reservado: o certificado já informa que não é transferível.', id);
  if (!text(c.valor, LIMITS.valor)) return refusal(`O valor pode ter até ${LIMITS.valor} caracteres.`, id);
  if (typeof c.naImagem !== 'boolean') return refusal('Escolha se a informação aparece na imagem.', id);
  if (!position(c.x) || !position(c.y)) return refusal('A posição da informação está fora da imagem.', id);
  const { tamanho: size, cor: color } = c;
  if (typeof size !== 'string' || !SIZES.has(size as Field['tamanho'])) return refusal('O tamanho do texto deve ser P, M ou G.', id);
  if (typeof color !== 'string' || !COLORS.has(color as Field['cor'])) return refusal('A cor do texto deve ser clara ou escura.', id);
  return { id, rotulo: c.rotulo, valor: c.valor, naImagem: c.naImagem, x: c.x, y: c.y, tamanho: size as Field['tamanho'], cor: color as Field['cor'] };
}

// Devolve um pedido NOVO só com os campos conhecidos (nada do corpo passa sem conferência).
export function validateRequest(body: unknown): RequestResult {
  if (!isObject(body)) return refusal('O pedido veio em formato inválido.');
  const { codigoTurma: codeClass, nome: name, descricao: description, fundo: background, campos: fields } = body;
  if (!text(codeClass, LIMITS.codigoTurma)) return refusal('Código da turma em formato inválido.');
  if (!text(name, LIMITS.nome, 1)) return refusal(`O título precisa ter de 1 a ${LIMITS.nome} caracteres.`);
  if (!text(description, LIMITS.descricao)) return refusal(`A descrição pode ter até ${LIMITS.descricao} caracteres.`);
  let backgroundOk: Background;
  if (isObject(background) && background.tipo === 'modelo') backgroundOk = { tipo: 'modelo' };
  else if (isObject(background) && background.tipo === 'arte' && typeof background.base64 === 'string') backgroundOk = { tipo: 'arte', base64: background.base64 };
  else return refusal('Escolha o modelo pronto ou envie uma arte.');
  if (!Array.isArray(fields) || fields.length < LIMITS.camposMin || fields.length > LIMITS.camposMax)
    return refusal(`Use de ${LIMITS.camposMin} a ${LIMITS.camposMax} informações.`);
  const seen = new Set<string>();
  const fieldsOk: Field[] = [];
  for (const c of fields) {
    const r = validateField(c, seen);
    if ('ok' in r) return r;
    fieldsOk.push(r);
  }
  return { ok: true, pedido: { codigoTurma: codeClass, nome: name, descricao: description, fundo: backgroundOk, campos: fieldsOk } };
}

const reasonOfText = (t: string) => PATTERNS_DATA_PERSONAL.find((p) => p.padrao.test(normalizeForCheck(t)))?.motivo;

export function findDataPersonal(fields: Field[], name: string, description: string): { campoId?: string; motivo: string } | null {
  for (const c of fields) {
    if (labelBanned(c.rotulo)) return { campoId: c.id, motivo: REASON_LABEL };
    const reason = reasonOfText(c.rotulo) ?? reasonOfText(c.valor);
    if (reason) return { campoId: c.id, motivo: reason };
  }
  const reason = reasonOfText(name) ?? reasonOfText(description);
  return reason ? { motivo: reason } : null;
}

// Mesmo formato de src/metadata/generateMetadata.ts: todos os campos (na imagem ou não) + "Transferível: não" por último.
export function buildJson(p: IpfsRequest, cidArtwork: string): ReturnType<typeof Contract.buildJson> {
  return {
    name: p.nome,
    description: p.descricao,
    image: `ipfs://${cidArtwork}`,
    attributes: [
      ...p.campos.map((c) => ({ trait_type: c.rotulo, value: c.valor })),
      { trait_type: LABEL_TRANSFERABLE, value: 'não' },
    ],
  };
}
