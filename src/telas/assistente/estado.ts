import { useCallback, useState } from 'react';
import type { Conexao, Endereco, FormMetadado, ResultadoEmissao } from '../../contracts/tipos';

// Estado compartilhado do assistente (contracts/rotas.md); o T-03 é dono. Só se acrescenta campo opcional.
export interface EstadoAssistente {
  conexao?: Conexao;
  form?: FormMetadado;
  cidArte?: string;
  cidJson?: string;
  contrato?: Endereco;
  resultados: ResultadoEmissao[];
}

const CHAVE = 'espm.assistente.v1';
type Guardado = Pick<EstadoAssistente, 'form' | 'cidArte' | 'cidJson' | 'contrato'>;

// localStorage é só atalho (a verdade está na blockchain): guarda o que o aluno digitou, nunca conta/saldo.
function ler(): EstadoAssistente {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Guardado;
    return { form: g.form, cidArte: g.cidArte, cidJson: g.cidJson, contrato: g.contrato, resultados: [] };
  } catch {
    return { resultados: [] };
  }
}

export function useEstadoAssistente() {
  const [estado, setEstado] = useState<EstadoAssistente>(ler);
  const atualizar = useCallback((p: Partial<EstadoAssistente>) => {
    setEstado((e) => {
      const novo = { ...e, ...p };
      try {
        const { form, cidArte, cidJson, contrato } = novo;
        localStorage.setItem(CHAVE, JSON.stringify({ form, cidArte, cidJson, contrato }));
      } catch { /* sem localStorage: segue sem atalho */ }
      return novo;
    });
  }, []);
  return { estado, atualizar };
}
