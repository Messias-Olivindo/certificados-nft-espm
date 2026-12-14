import { useCallback, useMemo } from 'react';
import type { Session } from '../../contracts/session';
import { save, readSession } from '../../session/storage';
import { useSession } from '../../session/useSession';
import type { AssistantState } from '../chain/state';
import type { ScreenProps } from '../chain/props';

// Adaptador: as telas de src/screens/chain/ (T-10) ainda falam EstadoAssistente; aqui ele é derivado da Sessao.
export function useChainState(): ScreenProps {
  const [s] = useSession();
  const state = useMemo<AssistantState>(
    () => ({ conexao: s.conexao, cidArte: s.arte?.cidArte, cidJson: s.arte?.cidJson, contrato: s.contrato, resultados: s.resultados }),
    [s],
  );
  const update = useCallback((p: Partial<AssistantState>) => {
    const q: Partial<Session> = {};
    if ('conexao' in p) q.conexao = p.conexao;
    if ('contrato' in p) q.contrato = p.contrato;
    if ('resultados' in p) q.resultados = p.resultados;
    if ('cidArte' in p || 'cidJson' in p) {
      const a = readSession().arte;
      q.arte = { cidArte: p.cidArte ?? a?.cidArte ?? '', cidJson: p.cidJson ?? a?.cidJson ?? '', origem: 'colada', conferida: false }; // M1-1: CID novo nunca vira "conferido" aqui; quem confere é o módulo Emitir
    }
    save(q); // `form` não existe mais na sessão: ignorado
  }, []);
  return { state, update };
}
