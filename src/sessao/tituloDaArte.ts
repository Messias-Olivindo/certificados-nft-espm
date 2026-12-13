import type { Sessao } from '../contracts/sessao';

// F7v1 P1-3: de quem é a arte guardada. Os campos descrevem só a arte GERADA aqui; arte colada (ou sem campos) não tem título conhecido.
export function tituloDaArte(s: Pick<Sessao, 'arte' | 'campos'>): string {
  const t = s.arte?.origem === 'gerada' ? s.campos?.find((c) => c.id === 'titulo')?.valor.trim() : undefined;
  return t || 'arte colada';
}
