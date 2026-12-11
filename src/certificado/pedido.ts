// Pedido do aluno: validação inteira (o corpo chega como unknown), dado pessoal e o JSON do certificado.
import type { Campo, Fundo, PedidoIpfs } from '../contracts/certificado';
import type * as Contrato from '../contracts/certificado';
import {
  CORES, ID_CAMPO, LIMITES, MOTIVO_ROTULO, PADROES_DADO_PESSOAL, ROTULO_TRANSFERIVEL, TAMANHOS,
  normalizarParaChecagem, rotuloBarrado, rotuloReservado,
} from './regras.ts';

export type ResultadoPedido =
  | { ok: true; pedido: PedidoIpfs }
  | { ok: false; erro: 'campos-invalidos'; detalhe: string; campoId?: string };

const recusa = (detalhe: string, campoId?: string): ResultadoPedido =>
  campoId === undefined ? { ok: false, erro: 'campos-invalidos', detalhe } : { ok: false, erro: 'campos-invalidos', detalhe, campoId };

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const texto = (v: unknown, max: number, min = 0): v is string => typeof v === 'string' && v.length <= max && v.trim().length >= min;
const posicao = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= LIMITES.posicaoMin && v <= LIMITES.posicaoMax;

function validarCampo(c: unknown, vistos: Set<string>): Campo | ResultadoPedido {
  if (!ehObjeto(c)) return recusa('Uma das informações veio em formato inválido.');
  const { id } = c;
  if (typeof id !== 'string' || !ID_CAMPO.test(id)) return recusa('Uma das informações veio com identificador inválido.');
  if (vistos.has(id)) return recusa('Há duas informações com o mesmo identificador.', id);
  vistos.add(id);
  if (!texto(c.rotulo, LIMITES.rotulo, 1))
    return recusa(`O nome da informação precisa ter de 1 a ${LIMITES.rotulo} caracteres.`, id);
  if (rotuloReservado(c.rotulo))
    return recusa('“Transferível” é reservado: o certificado já informa que não é transferível.', id);
  if (!texto(c.valor, LIMITES.valor)) return recusa(`O valor pode ter até ${LIMITES.valor} caracteres.`, id);
  if (typeof c.naImagem !== 'boolean') return recusa('Escolha se a informação aparece na imagem.', id);
  if (!posicao(c.x) || !posicao(c.y)) return recusa('A posição da informação está fora da imagem.', id);
  const { tamanho, cor } = c;
  if (typeof tamanho !== 'string' || !TAMANHOS.has(tamanho as Campo['tamanho'])) return recusa('O tamanho do texto deve ser P, M ou G.', id);
  if (typeof cor !== 'string' || !CORES.has(cor as Campo['cor'])) return recusa('A cor do texto deve ser clara ou escura.', id);
  return { id, rotulo: c.rotulo, valor: c.valor, naImagem: c.naImagem, x: c.x, y: c.y, tamanho: tamanho as Campo['tamanho'], cor: cor as Campo['cor'] };
}

// Devolve um pedido NOVO só com os campos conhecidos (nada do corpo passa sem conferência).
export function validarPedido(corpo: unknown): ResultadoPedido {
  if (!ehObjeto(corpo)) return recusa('O pedido veio em formato inválido.');
  const { codigoTurma, nome, descricao, fundo, campos } = corpo;
  if (!texto(codigoTurma, LIMITES.codigoTurma)) return recusa('Código da turma em formato inválido.');
  if (!texto(nome, LIMITES.nome, 1)) return recusa(`O título precisa ter de 1 a ${LIMITES.nome} caracteres.`);
  if (!texto(descricao, LIMITES.descricao)) return recusa(`A descrição pode ter até ${LIMITES.descricao} caracteres.`);
  let fundoOk: Fundo;
  if (ehObjeto(fundo) && fundo.tipo === 'modelo') fundoOk = { tipo: 'modelo' };
  else if (ehObjeto(fundo) && fundo.tipo === 'arte' && typeof fundo.base64 === 'string') fundoOk = { tipo: 'arte', base64: fundo.base64 };
  else return recusa('Escolha o modelo pronto ou envie uma arte.');
  if (!Array.isArray(campos) || campos.length < LIMITES.camposMin || campos.length > LIMITES.camposMax)
    return recusa(`Use de ${LIMITES.camposMin} a ${LIMITES.camposMax} informações.`);
  const vistos = new Set<string>();
  const camposOk: Campo[] = [];
  for (const c of campos) {
    const r = validarCampo(c, vistos);
    if ('ok' in r) return r;
    camposOk.push(r);
  }
  return { ok: true, pedido: { codigoTurma, nome, descricao, fundo: fundoOk, campos: camposOk } };
}

const motivoDoTexto = (t: string) => PADROES_DADO_PESSOAL.find((p) => p.padrao.test(normalizarParaChecagem(t)))?.motivo;

export function procurarDadoPessoal(campos: Campo[], nome: string, descricao: string): { campoId?: string; motivo: string } | null {
  for (const c of campos) {
    if (rotuloBarrado(c.rotulo)) return { campoId: c.id, motivo: MOTIVO_ROTULO };
    const motivo = motivoDoTexto(c.rotulo) ?? motivoDoTexto(c.valor);
    if (motivo) return { campoId: c.id, motivo };
  }
  const motivo = motivoDoTexto(nome) ?? motivoDoTexto(descricao);
  return motivo ? { motivo } : null;
}

// Mesmo formato de src/metadado/gerarMetadado.ts: todos os campos (na imagem ou não) + "Transferível: não" por último.
export function montarJson(p: PedidoIpfs, cidArte: string): ReturnType<typeof Contrato.montarJson> {
  return {
    name: p.nome,
    description: p.descricao,
    image: `ipfs://${cidArte}`,
    attributes: [
      ...p.campos.map((c) => ({ trait_type: c.rotulo, value: c.valor })),
      { trait_type: ROTULO_TRANSFERIVEL, value: 'não' },
    ],
  };
}
