import type { Session } from '../contracts/session';

// F7v1 P1-3: de quem é a arte guardada. Os campos descrevem só a arte GERADA aqui; arte colada (ou sem campos) não tem título conhecido.
export function titleOfArtwork(s: Pick<Session, 'arte' | 'campos'>): string {
  const t = s.arte?.origem === 'gerada' ? s.campos?.find((c) => c.id === 'titulo')?.valor.trim() : undefined;
  return t || 'arte colada';
}
