import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NETWORK } from '../../chain/network';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { CidsPanel } from './CidsPanel';
import { VerificationResult } from './VerificationResult';
import type { Verification } from './useVerificationOnEnter';
import './chain.css';

interface Props {
  c: Verification;
  /** Grava os códigos colados na Sessão (informativo: conferida=true nunca pula a conferência da próxima entrada). */
  onReleaseCodes: (cidArtwork: string, cidJson: string) => void;
}

// F7v1 P1-1/P1-2: o que vai para a cadeia (arte e título lidos agora) e a confirmação explícita antes do botão de entregar.
function BatchArtwork({ c }: { c: Verification }) {
  return (
    <div>
      <p><strong>Esta é a arte e o título que vão para os certificados:</strong></p>
      <img src={NETWORK.gatewaysIpfs[0] + c.cidArte} alt="Arte do certificado que será emitido" className="cadeia-arte" />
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

export function IssueVerification({ c, onReleaseCodes }: Props) {
  const [cidArtwork, setCidArtwork] = useState('');
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="h-conferencia">
      <h2 id="h-conferencia">Conferir a arte e o certificado</h2>
      {c.fase === 'sem-arte' && (
        <Notice type="info" nextStep={<><Link className="cadeia-link" to="/criar">Crie a arte</Link> ou use um endereço que você já tem (link logo abaixo).</>}>
          Falta a arte do certificado.
        </Notice>
      )}
      {c.fase === 'conferindo' && <Notice type="info">Conferindo os códigos no IPFS…</Notice>}
      {c.fase === 'painel' && (c.porCaixa
        ? <Notice type="info">Você confirmou que abriu no celular; o site não conseguiu conferir.</Notice>
        : <Notice type="ok">Os códigos foram conferidos agora e estão liberados.</Notice>)}
      {c.fase === 'resultado' && c.conf && <VerificationResult verification={c.conf} cidArtwork={c.cidArte ?? ''} cidJson={c.cidJson ?? ''} checkbox={c.caixa} setCheckbox={c.setCaixa} />}
      {c.libera && c.cidArte && <BatchArtwork c={c} />}
      {c.fase !== 'sem-arte' && <p><Button onClick={c.conferirDeNovo} disabled={c.fase === 'conferindo'}>Conferir de novo</Button></p>}
      <p>
        <Button className="botao-discreto" aria-expanded={open} onClick={() => setOpen((a) => !a)}>Já tenho os códigos (CID)</Button>
      </p>
      {open && (
        <CidsPanel
          cidArtwork={cidArtwork}
          setCidArtwork={setCidArtwork}
          showFieldArtwork
          labelContinue="Continuar: emitir certificados"
          onReleased={(a, j, byCheckbox, name) => {
            c.liberarPeloPainel(a, j, byCheckbox, name);
            onReleaseCodes(a, j);
            setOpen(false);
          }}
        />
      )}
    </section>
  );
}
