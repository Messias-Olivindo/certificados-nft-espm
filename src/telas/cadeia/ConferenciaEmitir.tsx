import { useState } from 'react';
import { Link } from 'react-router-dom';
import { REDE } from '../../cadeia/rede';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { PainelCids } from './PainelCids';
import { ResultadoConferencia } from './ResultadoConferencia';
import type { Conferencia } from './usarConferenciaAoEntrar';
import './cadeia.css';

interface Props {
  c: Conferencia;
  /** Grava os códigos colados na Sessão (informativo: conferida=true nunca pula a conferência da próxima entrada). */
  aoLiberarCodigos: (cidArte: string, cidJson: string) => void;
}

// F7v1 P1-1/P1-2: o que vai para a cadeia (arte e título lidos agora) e a confirmação explícita antes do botão de entregar.
function ArteDoLote({ c }: { c: Conferencia }) {
  return (
    <div>
      <p><strong>Esta é a arte e o título que vão para os certificados:</strong></p>
      <img src={REDE.gatewaysIpfs[0] + c.cidArte} alt="Arte do certificado que será emitido" className="cadeia-arte" />
      <p>
        {c.nome !== null
          ? <>Título: <strong>{c.nome}</strong></>
          : 'O site não conseguiu ler o título: confira no celular.'}
      </p>
      <label>
        <input type="checkbox" checked={c.confirmou} onChange={(e) => c.setConfirmou(e.target.checked)} />{' '}
        Esta é a arte e o título da nossa equipe
      </label>
    </div>
  );
}

export function ConferenciaEmitir({ c, aoLiberarCodigos }: Props) {
  const [cidArte, setCidArte] = useState('');
  const [aberto, setAberto] = useState(false);
  return (
    <section aria-labelledby="h-conferencia">
      <h2 id="h-conferencia">Conferir a arte e o certificado</h2>
      {c.fase === 'sem-arte' && (
        <Aviso tipo="info" proximoPasso={<><Link className="cadeia-link" to="/criar">Crie a arte</Link> ou use um endereço que você já tem (link logo abaixo).</>}>
          Falta a arte do certificado.
        </Aviso>
      )}
      {c.fase === 'conferindo' && <Aviso tipo="info">Conferindo os códigos no IPFS…</Aviso>}
      {c.fase === 'painel' && (c.porCaixa
        ? <Aviso tipo="info">Você confirmou que abriu no celular; o site não conseguiu conferir.</Aviso>
        : <Aviso tipo="ok">Os códigos foram conferidos agora e estão liberados.</Aviso>)}
      {c.fase === 'resultado' && c.conf && <ResultadoConferencia conf={c.conf} cidArte={c.cidArte ?? ''} cidJson={c.cidJson ?? ''} caixa={c.caixa} setCaixa={c.setCaixa} />}
      {c.libera && c.cidArte && <ArteDoLote c={c} />}
      {c.fase !== 'sem-arte' && <p><Botao onClick={c.conferirDeNovo} disabled={c.fase === 'conferindo'}>Conferir de novo</Botao></p>}
      <p>
        <Botao className="botao-discreto" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>Já tenho os códigos (CID)</Botao>
      </p>
      {aberto && (
        <PainelCids
          cidArte={cidArte}
          setCidArte={setCidArte}
          mostrarCampoArte
          rotuloContinuar="Continuar: emitir certificados"
          onLiberado={(a, j, porCaixa, nome) => {
            c.liberarPeloPainel(a, j, porCaixa, nome);
            aoLiberarCodigos(a, j);
            setAberto(false);
          }}
        />
      )}
    </section>
  );
}
