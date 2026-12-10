import { useEffect, useState } from 'react';
import { cadeia } from '../../cadeia';
import type { Endereco } from '../../contracts/tipos';
import { TelaEmitir, TelaProva, TelaPublicar } from '../cadeia';
import './assistente.css';
import { PainelCids } from './PainelCids';
import { TelaConectar } from './TelaConectar';
import { TelaMetadado } from './TelaMetadado';
import { useEstadoAssistente } from './estado';

const PASSOS = ['Conectar', 'Metadado', 'Publicar', 'Emitir', 'Prova'];
type Atalho = 'cids' | 'contrato' | null;
type Eip1193 = { on?: (e: string, f: (...a: unknown[]) => void) => void; removeListener?: (e: string, f: (...a: unknown[]) => void) => void };

function AtalhoCids({ onLiberado, rotulo = 'Continuar: publicar o contrato' }: { onLiberado: (a: string, j: string) => void; rotulo?: string }) {
  const [arte, setArte] = useState('');
  return <PainelCids cidArte={arte} setCidArte={setArte} mostrarCampoArte rotuloContinuar={rotulo} onLiberado={onLiberado} />;
}

function AtalhoContrato({ onOk, conectado }: { onOk: (c: Endereco) => void; conectado: boolean }) {
  const [end, setEnd] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [estranho, setEstranho] = useState<Endereco | null>(null); // contrato que serve, mas não é o de referência: pede confirmação
  const valido = /^0x[0-9a-fA-F]{40}$/.test(end.trim());

  async function checar() {
    if (!conectado) { setMsg('Conecte a carteira primeiro.'); return; }
    setMsg(null); setEstranho(null); setOcupado(true);
    try {
      const c = end.trim() as Endereco;
      const r = await cadeia.checarContrato(c);
      if (r.ok && !r.reconhecido) setEstranho(c);
      else if (r.ok) onOk(c);
      else setMsg(r.motivo ?? 'Este contrato não serve para emitir.');
    } catch {
      setMsg('Não consegui checar o contrato agora. Tente de novo.');
    } finally { setOcupado(false); }
  }

  return (
    <section aria-labelledby="h-ct">
      <h3 id="h-ct">Já tenho contrato</h3>
      <p>
        <label htmlFor="end-contrato">Endereço do contrato (começa com 0x)</label>
        <input id="end-contrato" value={end} onChange={(e) => { setEnd(e.target.value); setMsg(null); setEstranho(null); }} />
      </p>
      {!end.trim() && <p role="status">Cole o endereço do contrato.</p>}
      {end && !valido && <p role="status">O endereço tem 42 caracteres e começa com 0x.</p>}
      <button type="button" onClick={checar} disabled={!valido || ocupado}>{ocupado ? 'Checando…' : 'Checar contrato'}</button>
      {msg && <p role="alert">{msg}</p>}
      {estranho && (
        <p role="alert">
          Este contrato não é o de referência deste site (a página pública vai dizer "contrato não reconhecido"). Emitir nele mesmo assim?{' '}
          <button type="button" onClick={() => onOk(estranho)}>Continuar mesmo assim</button>
        </p>
      )}
    </section>
  );
}

export function Assistente() {
  const { estado, atualizar } = useEstadoAssistente();
  const [passo, setPasso] = useState(1);
  const [atalho, setAtalho] = useState<Atalho>(null);
  const ir = (p: number) => { setAtalho(null); setPasso(p); };
  const irContrato = (c: Endereco) => { atualizar({ contrato: c }); ir(4); };
  const [refazer, setRefazer] = useState(false); // true = TelaConectar tem que refazer a conexão (conta/rede mudou)
  const semConexao = !estado.conexao;

  // Trocar conta ou rede na MetaMask: nada da conta/rede antiga pode sobrar (conexão, contrato, resultados, oferta).
  useEffect(() => {
    const eth = (window as unknown as { ethereum?: Eip1193 }).ethereum;
    if (!eth?.on) return;
    const aoMudar = (refaz: boolean) => {
      atualizar({ conexao: undefined, contrato: undefined, resultados: [] });
      setPasso((p) => (p >= 3 ? 1 : p));
      setRefazer(refaz);
    };
    // lista vazia = carteira desconectada: limpa e espera o aluno clicar em conectar
    const contas = (c: unknown) => aoMudar(!(Array.isArray(c) && c.length === 0));
    const rede = () => aoMudar(true);
    eth.on('accountsChanged', contas);
    eth.on('chainChanged', rede);
    return () => { eth.removeListener?.('accountsChanged', contas); eth.removeListener?.('chainChanged', rede); };
  }, [atualizar]);
  // Trava: sem os dois CIDs conferidos/liberados (guardados só ao liberar), o passo 4 não renderiza.
  const cidsLiberados = !!estado.cidArte && !!estado.cidJson;
  const props = { estado, atualizar };

  const aviso = (
    <>
      Este site <strong>nunca</strong> pede sua frase de recuperação.
    </>
  );

  let corpo;
  if (atalho === 'cids') {
    corpo = <AtalhoCids onLiberado={(a, j) => { atualizar({ cidArte: a, cidJson: j }); ir(3); }} />;
  } else if (atalho === 'contrato') {
    corpo = <AtalhoContrato onOk={irContrato} conectado={!semConexao} />;
  } else if (passo === 1) {
    corpo = <TelaConectar {...props} refazer={refazer} onRefeito={() => setRefazer(false)} onContinuar={() => ir(2)} onContrato={irContrato} />;
  } else if (passo === 2) {
    corpo = <TelaMetadado {...props} onLiberado={() => ir(3)} />;
  } else if (semConexao) {
    corpo = <p role="status">Conecte a carteira primeiro. <button type="button" onClick={() => ir(1)}>Ir para o passo 1</button></p>;
  } else if (passo === 3) {
    corpo = (
      <>
        <TelaPublicar {...props} />
        {estado.contrato && <p><button type="button" onClick={() => ir(4)}>Continuar: emitir com {estado.contrato}</button></p>}
      </>
    );
  } else if (passo === 4 && !cidsLiberados) {
    corpo = (
      <>
        <p role="status">Antes de emitir, confira os CIDs da arte e do JSON.</p>
        <AtalhoCids rotulo="Continuar: emitir certificados" onLiberado={(a, j) => atualizar({ cidArte: a, cidJson: j })} />
      </>
    );
  } else if (passo === 4) {
    corpo = (
      <>
        <TelaEmitir {...props} />
        {estado.contrato && <p><button type="button" onClick={() => ir(5)}>Ver a prova e o kit</button></p>}
      </>
    );
  } else {
    corpo = <TelaProva {...props} />;
  }

  return (
    <main className="assistente">
      <h1>Certificados NFT</h1>
      <p className="aviso" role="note">{aviso}</p>
      <nav aria-label="Passos">
        <ol className="passos">
          {PASSOS.map((nome, i) => (
            <li key={nome} aria-current={!atalho && passo === i + 1 ? 'step' : undefined}>{nome}</li>
          ))}
        </ol>
        <p>
          <button type="button" onClick={() => setAtalho('cids')}>Já tenho os CIDs</button>{' '}
          <button type="button" onClick={() => setAtalho('contrato')}>Já tenho contrato</button>{' '}
          {atalho && <button type="button" onClick={() => setAtalho(null)}>Voltar ao passo {passo}</button>}
        </p>
      </nav>
      {corpo}
      {passo >= 2 && !atalho && (
        <p><button type="button" onClick={() => ir(passo - 1)}>Voltar</button></p>
      )}
    </main>
  );
}
