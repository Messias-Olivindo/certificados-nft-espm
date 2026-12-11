import { useCallback, useMemo } from 'react';
import type { Sessao } from '../../contracts/sessao';
import { gravar, lerSessao } from '../../sessao/armazenamento';
import { usarSessao } from '../../sessao/usarSessao';
import type { EstadoAssistente } from '../assistente/estado';
import type { PropsTela } from '../cadeia/props';

// Adaptador: as telas de src/telas/cadeia/ (T-10) ainda falam EstadoAssistente; aqui ele é derivado da Sessao.
function useEstadoCadeia(): PropsTela {
  const [s] = usarSessao();
  const estado = useMemo<EstadoAssistente>(
    () => ({ conexao: s.conexao, cidArte: s.arte?.cidArte, cidJson: s.arte?.cidJson, contrato: s.contrato, resultados: s.resultados }),
    [s],
  );
  const atualizar = useCallback((p: Partial<EstadoAssistente>) => {
    const q: Partial<Sessao> = {};
    if ('conexao' in p) q.conexao = p.conexao;
    if ('contrato' in p) q.contrato = p.contrato;
    if ('resultados' in p) q.resultados = p.resultados;
    if ('cidArte' in p || 'cidJson' in p) {
      const a = lerSessao().arte;
      q.arte = { cidArte: p.cidArte ?? a?.cidArte ?? '', cidJson: p.cidJson ?? a?.cidJson ?? '', origem: 'colada', conferida: false }; // M1-1: CID novo nunca vira "conferido" aqui; quem confere é o módulo Emitir
    }
    gravar(q); // `form` não existe mais na sessão: ignorado
  }, []);
  return { estado, atualizar };
}
export const usarEstadoCadeia = useEstadoCadeia; // alias: o eslint de hooks exige "use" + maiúscula
