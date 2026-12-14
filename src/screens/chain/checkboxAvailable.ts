import type { CidsVerification } from '../../contracts/types';

// F7v1 H1-3: regra única da caixa "abri no celular" (Emitir e PainelCids): só com a rede bloqueada de verdade e o par diferente.
// Com json/arte 'falhou' a rede respondeu: um certificado que não abre aqui não abre no celular, e liberar o emitiria quebrado para sempre.
export const checkboxAvailable = (verification: CidsVerification, cidArtwork: string, cidJson: string) => verification.json === 'bloqueado' && cidArtwork !== cidJson;
