import { useState } from 'react';
import { verifyCids } from '../../metadata/verifyCids';
import { checkboxAvailable } from './checkboxAvailable';
import { validateCids } from '../../metadata/validation';
import type { CidsVerification } from '../../contracts/types';
import { TermHelp } from '../../ui/TermHelp';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { VerificationResult } from './VerificationResult';

interface Props {
  cidArtwork: string;
  setCidArtwork: (v: string) => void;
  showFieldArtwork: boolean; // na tela 2 o CID da arte já foi pedido acima
  onReleased: (cidArtwork: string, cidJson: string, byCheckbox: boolean, name: string | null) => void; // porCaixa: o site não conseguiu conferir; quem liberou foi a caixa do celular
  labelContinue: string;
}

// "Já tenho os códigos (CID)": cola os dois CIDs, confere nos gateways. Sem liberaEmissao nem a caixa marcada, o botão de continuar nem existe.
// Os botões são secundários: o principal da página é o de emitir (1 principal por tela).
export function CidsPanel({ cidArtwork, setCidArtwork, showFieldArtwork, onReleased, labelContinue }: Props) {
  const [cidJson, setCidJson] = useState('');
  // A conferência vale só para o par {arte, json} conferido; qualquer troca (inclusive o campo da arte, que mora no pai) a apaga.
  const [saved, setSaved] = useState<{ conf: CidsVerification; arte: string; json: string } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [checkbox, setCheckbox] = useState(false);
  const artwork = cidArtwork.trim();
  const json = cidJson.trim();
  const v = validateCids(artwork, json);
  const equal = v.ok && artwork === json; // F7v1 H1-1: recusa antes de conferir
  const valid = saved && saved.arte === artwork && saved.json === json ? saved : null;
  const verification = valid?.conf ?? null;
  if (saved && !valid) { setSaved(null); setCheckbox(false); } // par mudou: apaga (ajuste de estado durante o render)

  async function verify() {
    setVerifying(true); setSaved(null); setCheckbox(false);
    try { setSaved({ conf: await verifyCids(artwork, json), arte: artwork, json }); } finally { setVerifying(false); }
  }

  return (
    <section aria-labelledby="h-cids">
      <h3 id="h-cids">Conferir os CIDs</h3>
      <p>Depois de subir o <code>certificado.json</code> no Pinata, cole aqui o CID dele.</p>
      <TermHelp termo="cid" />
      {showFieldArtwork && <Field label="CID da arte" value={cidArtwork} onChange={(e) => setCidArtwork(e.target.value)} />}
      <Field label="CID do JSON" value={cidJson} onChange={(e) => setCidJson(e.target.value)} />
      {!v.ok && <Notice type="info">{v.mensagem}</Notice>}
      {equal && <Notice type="erro">Os dois códigos são iguais: o da arte e o das informações do certificado são arquivos diferentes.</Notice>}
      <Button onClick={verify} disabled={!v.ok || equal || verifying}>
        {verifying ? 'Conferindo…' : 'Conferir CIDs'}
      </Button>
      {verification && (
        <>
          <VerificationResult verification={verification} cidArtwork={valid!.arte} cidJson={valid!.json} checkbox={checkbox} setCheckbox={setCheckbox} />
          {(verification.liberaEmissao || (checkbox && checkboxAvailable(verification, valid!.arte, valid!.json))) && (
            <p><Button onClick={() => onReleased(valid!.arte, valid!.json, !verification.liberaEmissao, verification.nome)}>{labelContinue}</Button></p>
          )}
        </>
      )}
    </section>
  );
}
