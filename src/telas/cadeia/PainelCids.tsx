import { useState } from 'react';
import { conferirCids } from '../../metadado/conferirCids';
import { validarCids } from '../../metadado/validacao';
import type { ConferenciaCids } from '../../contracts/tipos';

const AVISO_ERRO = 'Um certificado emitido com CID errado não pode ser corrigido: o contrato não troca o endereço nem apaga o certificado.';
const TXT = { ok: 'abriu', falhou: 'não abriu', bloqueado: 'sem resposta' } as const;

interface Props {
  cidArte: string;
  setCidArte: (v: string) => void;
  mostrarCampoArte: boolean; // na tela 2 o CID da arte já foi pedido acima
  onLiberado: (cidArte: string, cidJson: string) => void;
  rotuloContinuar: string;
}

// Conferência dos CIDs (trava mais importante): sem liberaEmissao nem a caixa marcada, o botão de continuar nem existe.
export function PainelCids({ cidArte, setCidArte, mostrarCampoArte, onLiberado, rotuloContinuar }: Props) {
  const [cidJson, setCidJson] = useState('');
  // A conferência vale só para o par {arte, json} conferido; qualquer troca (inclusive o campo da arte, que mora no pai) a apaga.
  const [guardada, setGuardada] = useState<{ conf: ConferenciaCids; arte: string; json: string } | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [caixa, setCaixa] = useState(false);
  const arte = cidArte.trim();
  const json = cidJson.trim();
  const v = validarCids(arte, json);
  const valida = guardada && guardada.arte === arte && guardada.json === json ? guardada : null;
  const conf = valida?.conf ?? null;
  if (guardada && !valida) { setGuardada(null); setCaixa(false); } // par mudou: apaga (ajuste de estado durante o render)

  async function conferir() {
    setConferindo(true); setGuardada(null); setCaixa(false);
    try { setGuardada({ conf: await conferirCids(arte, json), arte, json }); } finally { setConferindo(false); }
  }

  return (
    <section aria-labelledby="h-cids">
      <h3 id="h-cids">Conferir os CIDs</h3>
      <p>Depois de subir o <code>certificado.json</code> no Pinata, cole aqui o CID dele.</p>
      {mostrarCampoArte && (
        <p>
          <label htmlFor="cid-arte-conf">CID da arte</label>
          <input id="cid-arte-conf" value={cidArte} onChange={(e) => setCidArte(e.target.value)} />
        </p>
      )}
      <p>
        <label htmlFor="cid-json">CID do JSON</label>
        <input id="cid-json" value={cidJson} onChange={(e) => setCidJson(e.target.value)} />
      </p>
      {!v.ok && <p role="status">{v.mensagem}</p>}
      <button type="button" onClick={conferir} disabled={!v.ok || conferindo}>
        {conferindo ? 'Conferindo…' : 'Conferir CIDs'}
      </button>

      {conf && (
        <div role="status">
          <ul>
            <li>JSON: {TXT[conf.json]}</li>
            <li>Arte: {TXT[conf.arte]}</li>
            <li>
              O campo image do JSON aponta para a arte:{' '}
              {conf.imageBate === null ? 'não deu para conferir' : conf.imageBate ? 'sim' : 'NÃO (o image do JSON é outro CID)'}
            </li>
          </ul>
          {(conf.json === 'bloqueado' || conf.arte === 'bloqueado') && (
            <p><strong>Seu gateway parece bloqueado (rede da escola?). Use o roteador do celular.</strong></p>
          )}
          {conf.liberaEmissao ? <p>Tudo certo: JSON e arte abriram e batem.</p> : (
            <>
              <p><strong>Não deu para confirmar. A emissão fica travada.</strong></p>
              <p><strong>{AVISO_ERRO}</strong></p>
              <label>
                <input type="checkbox" checked={caixa} onChange={(e) => setCaixa(e.target.checked)} />{' '}
                Abri o JSON e a arte no celular e funcionou
              </label>
            </>
          )}
          {conf.liberaEmissao && <p>{AVISO_ERRO}</p>}
          {(conf.liberaEmissao || caixa) && (
            <p><button type="button" onClick={() => onLiberado(valida!.arte, valida!.json)}>{rotuloContinuar}</button></p>
          )}
        </div>
      )}
    </section>
  );
}
