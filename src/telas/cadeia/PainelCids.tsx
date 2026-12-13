import { useState } from 'react';
import { conferirCids } from '../../metadado/conferirCids';
import { caixaDisponivel } from './caixaDisponivel';
import { validarCids } from '../../metadado/validacao';
import type { ConferenciaCids } from '../../contracts/tipos';
import { AjudaTermo } from '../../ui/AjudaTermo';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { ResultadoConferencia } from './ResultadoConferencia';

interface Props {
  cidArte: string;
  setCidArte: (v: string) => void;
  mostrarCampoArte: boolean; // na tela 2 o CID da arte já foi pedido acima
  onLiberado: (cidArte: string, cidJson: string, porCaixa: boolean, nome: string | null) => void; // porCaixa: o site não conseguiu conferir; quem liberou foi a caixa do celular
  rotuloContinuar: string;
}

// "Já tenho os códigos (CID)": cola os dois CIDs, confere nos gateways. Sem liberaEmissao nem a caixa marcada, o botão de continuar nem existe.
// Os botões são secundários: o principal da página é o de emitir (1 principal por tela).
export function PainelCids({ cidArte, setCidArte, mostrarCampoArte, onLiberado, rotuloContinuar }: Props) {
  const [cidJson, setCidJson] = useState('');
  // A conferência vale só para o par {arte, json} conferido; qualquer troca (inclusive o campo da arte, que mora no pai) a apaga.
  const [guardada, setGuardada] = useState<{ conf: ConferenciaCids; arte: string; json: string } | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [caixa, setCaixa] = useState(false);
  const arte = cidArte.trim();
  const json = cidJson.trim();
  const v = validarCids(arte, json);
  const iguais = v.ok && arte === json; // F7v1 H1-1: recusa antes de conferir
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
      <AjudaTermo termo="cid" />
      {mostrarCampoArte && <Campo rotulo="CID da arte" value={cidArte} onChange={(e) => setCidArte(e.target.value)} />}
      <Campo rotulo="CID do JSON" value={cidJson} onChange={(e) => setCidJson(e.target.value)} />
      {!v.ok && <Aviso tipo="info">{v.mensagem}</Aviso>}
      {iguais && <Aviso tipo="erro">Os dois códigos são iguais: o da arte e o das informações do certificado são arquivos diferentes.</Aviso>}
      <Botao onClick={conferir} disabled={!v.ok || iguais || conferindo}>
        {conferindo ? 'Conferindo…' : 'Conferir CIDs'}
      </Botao>
      {conf && (
        <>
          <ResultadoConferencia conf={conf} cidArte={valida!.arte} cidJson={valida!.json} caixa={caixa} setCaixa={setCaixa} />
          {(conf.liberaEmissao || (caixa && caixaDisponivel(conf, valida!.arte, valida!.json))) && (
            <p><Botao onClick={() => onLiberado(valida!.arte, valida!.json, !conf.liberaEmissao, conf.nome)}>{rotuloContinuar}</Botao></p>
          )}
        </>
      )}
    </section>
  );
}
