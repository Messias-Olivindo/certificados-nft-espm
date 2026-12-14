import { useEffect, useRef, useState } from 'react';
import type { CidsVerification } from '../../contracts/types';
import { verifyCids } from '../../metadata/verifyCids';
import { checkboxAvailable } from './checkboxAvailable';

const FAILURE_GENERAL: CidsVerification = { json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false };
export const LOCK_WITHOUT_ARTWORK = 'Falta a arte do certificado: crie a arte ou informe os códigos que você já tem.';
export const LOCK_VERIFYING = 'Conferindo os códigos no IPFS…';
export const LOCK_CONFIRM = 'Marque que esta é a arte e o título da nossa equipe.';
export const LOCK_NOT_CONFIRMED = 'Não deu para confirmar os códigos. Confira de novo ou marque que abriu no celular.';

type Par = { cidArte: string; cidJson: string };
type Finding = { chave: string; rodada: number; conf?: CidsVerification; painel?: boolean; porCaixa?: boolean; caixa: boolean; nome?: string | null; confirmou: boolean };

// M1-1: Emitir CONFERE SEMPRE. O resultado mora só aqui (estado do componente): `arte.conferida` da Sessão nunca é lido,
// então nada gravado vale na próxima entrada. Cada montagem do módulo começa "conferindo" e só libera quando o IPFS responde.
export function useVerificationOnEnter(artwork: Par | undefined) {
  const cidArtwork = artwork?.cidArte;
  const cidJson = artwork?.cidJson;
  const key = cidArtwork === undefined ? '' : `${cidArtwork}\n${cidJson}`;
  const [round, setRound] = useState(0);
  const [finding, setFinding] = useState<Finding | null>(null);
  const releasedInPanel = useRef<string | null>(null); // par que o aluno acabou de conferir no PainelCids: não repete a conferência

  useEffect(() => {
    if (cidArtwork === undefined || cidJson === undefined || releasedInPanel.current === key) return;
    let live = true;
    const save = (verification: CidsVerification) => live && setFinding({ chave: key, rodada: round, conf: verification, caixa: false, confirmou: false });
    verifyCids(cidArtwork, cidJson).then(save, () => save(FAILURE_GENERAL));
    return () => { live = false; };
  }, [key, round, cidArtwork, cidJson]);

  // Resultado de outro par ou de outra rodada não vale: enquanto não chega o novo, está "conferindo".
  const current = finding && finding.chave === key && finding.rodada === round ? finding : null;
  const phase = !artwork ? 'sem-arte' : !current ? 'conferindo' : current.painel ? 'painel' : 'resultado';
  const checkbox = current?.caixa ?? false;
  // F7v1 H1-3: a caixa do celular só vale com a rede bloqueada de verdade (json 'bloqueado') e o par diferente
  const checkboxCounts = checkbox && !!current?.conf && cidArtwork !== undefined && cidJson !== undefined && checkboxAvailable(current.conf, cidArtwork, cidJson);
  const releases = phase === 'painel' || (phase === 'resultado' && (!!current?.conf?.liberaEmissao || checkboxCounts));
  const confirmed = current?.confirmou ?? false; // F7v1 P1-2: vale só para este par e esta conferência (o Achado novo zera)
  const lock = phase === 'sem-arte' ? LOCK_WITHOUT_ARTWORK : phase === 'conferindo' ? LOCK_VERIFYING : !releases ? LOCK_NOT_CONFIRMED : !confirmed ? LOCK_CONFIRM : undefined;

  return {
    fase: phase, conf: current?.conf, caixa: checkbox, trava: lock, porCaixa: !!current?.porCaixa, libera: releases, confirmou: confirmed,
    cidArte: cidArtwork, cidJson, nome: current?.conf?.nome ?? current?.nome ?? null,
    setConfirmou: (v: boolean) => setFinding((a) => (a ? { ...a, confirmou: v } : a)),
    setCaixa: (v: boolean) => setFinding((a) => (a ? { ...a, caixa: v } : a)),
    conferirDeNovo: () => { releasedInPanel.current = null; setFinding(null); setRound((n) => n + 1); },
    liberarPeloPainel: (a: string, j: string, byCheckbox = false, name: string | null = null) => {
      const c = `${a}\n${j}`;
      releasedInPanel.current = c;
      setFinding({ chave: c, rodada: round, painel: true, porCaixa: byCheckbox, caixa: false, nome: name, confirmou: false });
    },
  };
}

export type Verification = ReturnType<typeof useVerificationOnEnter>;
