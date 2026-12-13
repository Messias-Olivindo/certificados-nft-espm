import { useEffect, useRef, useState } from 'react';
import type { ConferenciaCids } from '../../contracts/tipos';
import { conferirCids } from '../../metadado/conferirCids';
import { caixaDisponivel } from './caixaDisponivel';

const FALHA_GERAL: ConferenciaCids = { json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false };
export const TRAVA_SEM_ARTE = 'Falta a arte do certificado: crie a arte ou informe os códigos que você já tem.';
export const TRAVA_CONFERINDO = 'Conferindo os códigos no IPFS…';
export const TRAVA_CONFIRMAR = 'Marque que esta é a arte e o título da nossa equipe.';
export const TRAVA_NAO_CONFIRMOU = 'Não deu para confirmar os códigos. Confira de novo ou marque que abriu no celular.';

type Par = { cidArte: string; cidJson: string };
type Achado = { chave: string; rodada: number; conf?: ConferenciaCids; painel?: boolean; porCaixa?: boolean; caixa: boolean; nome?: string | null; confirmou: boolean };

// M1-1: Emitir CONFERE SEMPRE. O resultado mora só aqui (estado do componente): `arte.conferida` da Sessão nunca é lido,
// então nada gravado vale na próxima entrada. Cada montagem do módulo começa "conferindo" e só libera quando o IPFS responde.
function useConferenciaAoEntrar(arte: Par | undefined) {
  const cidArte = arte?.cidArte;
  const cidJson = arte?.cidJson;
  const chave = cidArte === undefined ? '' : `${cidArte}\n${cidJson}`;
  const [rodada, setRodada] = useState(0);
  const [achado, setAchado] = useState<Achado | null>(null);
  const liberadoNoPainel = useRef<string | null>(null); // par que o aluno acabou de conferir no PainelCids: não repete a conferência

  useEffect(() => {
    if (cidArte === undefined || cidJson === undefined || liberadoNoPainel.current === chave) return;
    let vivo = true;
    const guardar = (conf: ConferenciaCids) => vivo && setAchado({ chave, rodada, conf, caixa: false, confirmou: false });
    conferirCids(cidArte, cidJson).then(guardar, () => guardar(FALHA_GERAL));
    return () => { vivo = false; };
  }, [chave, rodada, cidArte, cidJson]);

  // Resultado de outro par ou de outra rodada não vale: enquanto não chega o novo, está "conferindo".
  const atual = achado && achado.chave === chave && achado.rodada === rodada ? achado : null;
  const fase = !arte ? 'sem-arte' : !atual ? 'conferindo' : atual.painel ? 'painel' : 'resultado';
  const caixa = atual?.caixa ?? false;
  // F7v1 H1-3: a caixa do celular só vale com a rede bloqueada de verdade (json 'bloqueado') e o par diferente
  const caixaVale = caixa && !!atual?.conf && cidArte !== undefined && cidJson !== undefined && caixaDisponivel(atual.conf, cidArte, cidJson);
  const libera = fase === 'painel' || (fase === 'resultado' && (!!atual?.conf?.liberaEmissao || caixaVale));
  const confirmou = atual?.confirmou ?? false; // F7v1 P1-2: vale só para este par e esta conferência (o Achado novo zera)
  const trava = fase === 'sem-arte' ? TRAVA_SEM_ARTE : fase === 'conferindo' ? TRAVA_CONFERINDO : !libera ? TRAVA_NAO_CONFIRMOU : !confirmou ? TRAVA_CONFIRMAR : undefined;

  return {
    fase, conf: atual?.conf, caixa, trava, porCaixa: !!atual?.porCaixa, libera, confirmou,
    cidArte, cidJson, nome: atual?.conf?.nome ?? atual?.nome ?? null,
    setConfirmou: (v: boolean) => setAchado((a) => (a ? { ...a, confirmou: v } : a)),
    setCaixa: (v: boolean) => setAchado((a) => (a ? { ...a, caixa: v } : a)),
    conferirDeNovo: () => { liberadoNoPainel.current = null; setAchado(null); setRodada((n) => n + 1); },
    liberarPeloPainel: (a: string, j: string, porCaixa = false, nome: string | null = null) => {
      const c = `${a}\n${j}`;
      liberadoNoPainel.current = c;
      setAchado({ chave: c, rodada, painel: true, porCaixa, caixa: false, nome, confirmou: false });
    },
  };
}
export const usarConferenciaAoEntrar = useConferenciaAoEntrar; // alias: o eslint de hooks exige "use" + maiúscula

export type Conferencia = ReturnType<typeof useConferenciaAoEntrar>;
