import type { ConferenciaCids } from '../../contracts/tipos';

// F7v1 H1-3: regra única da caixa "abri no celular" (Emitir e PainelCids): só com a rede bloqueada de verdade e o par diferente.
// Com json/arte 'falhou' a rede respondeu: um certificado que não abre aqui não abre no celular, e liberar o emitiria quebrado para sempre.
export const caixaDisponivel = (conf: ConferenciaCids, cidArte: string, cidJson: string) => conf.json === 'bloqueado' && cidArte !== cidJson;
