import { useSyncExternalStore } from 'react';
import type { Session } from '../contracts/session';
import { sign, save, readSession } from './storage';

// Todos os componentes enxergam a mesma sessão; `gravar` tem identidade estável.
export function useSession(): [Session, (partial: Partial<Session>) => void] {
  return [useSyncExternalStore(sign, readSession, readSession), save];
}
