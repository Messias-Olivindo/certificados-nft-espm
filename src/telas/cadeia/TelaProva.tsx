import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cadeia } from '../../cadeia';
import type { TokenInfo } from '../../contracts/tipos';
import { KitEntrega } from '../../kit/KitEntrega';
import { montarKit } from '../../kit/montarKit';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import type { PropsTela } from './props';
import { CHAVE_EQUIPE } from './rastros';
import './cadeia.css';

const MSG_SOURCIFY = {
  verificado: 'Código verificado no Sourcify.',
  'ja-verificado': 'Esse código já estava verificado no Sourcify.',
  falhou: 'Não consegui verificar agora. Tente de novo em alguns minutos.',
} as const;

function nova(url: string) {
  return { className: 'cadeia-link', href: url, target: '_blank', rel: 'noopener noreferrer' } as const;
}

export function TelaProva({ estado }: PropsTela) {
  const contrato = estado.contrato;
  const [tokens, setTokens] = useState<TokenInfo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sourcify, setSourcify] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);
  const verificandoRef = useRef(false);

  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (!contrato) return;
    let vivo = true;
    cadeia.listarTokens(contrato).then(
      (t) => vivo && setTokens(t),
      () => vivo && setErro('Não consegui ler os certificados agora.'),
    );
    return () => { vivo = false; };
  }, [contrato, tentativa]);

  const recarregar = () => { setErro(null); setTokens(null); setTentativa((n) => n + 1); };

  async function verificar() {
    if (verificandoRef.current || !contrato) return;
    verificandoRef.current = true;
    setVerificando(true);
    try { setSourcify(MSG_SOURCIFY[await cadeia.verificarSourcify(contrato)]); }
    catch { setSourcify(MSG_SOURCIFY.falhou); }
    finally { verificandoRef.current = false; setVerificando(false); }
  }

if (!contrato) return <section><h2>Prova</h2><p>Publique o contrato e emita os certificados para ver a prova.</p></section>;

  const equipe = (() => { try { return localStorage.getItem(CHAVE_EQUIPE) ?? ''; } catch { return ''; } })();
  const conta = estado.conexao?.conta;
  const origem = window.location.origin;
  const params = new URLSearchParams({ contrato, ...(estado.cidJson ? { cid: estado.cidJson } : {}) });

  return (
    <section>
      <h2>Prova</h2>
      <p className="cadeia-acoes">
        <a {...nova(cadeia.linkExplorador(contrato, 'address'))}>Contrato no Etherscan</a>
        <a {...nova(cadeia.linkRemix(contrato))}>Abrir no Remix</a>
        <Link className="cadeia-link" to={`/integracao?${params}`}>Levar para o seu sistema</Link>
      </p>
      <p><Botao onClick={() => void verificar()} disabled={verificando}>Verificar código no Sourcify</Botao></p>
      {sourcify && <Aviso tipo={sourcify === MSG_SOURCIFY.falhou ? 'erro' : 'ok'}>{sourcify}</Aviso>}
      {erro && (
        <Aviso tipo="erro" proximoPasso={<>confira a sua internet e clique em <Botao onClick={recarregar}>Tentar de novo</Botao></>}>
          {erro}
        </Aviso>
      )}
      {!tokens && !erro && <p>Lendo os certificados na blockchain…</p>}
      {tokens?.length === 0 && <p>Ainda não há certificados emitidos neste contrato.</p>}
      {tokens?.map((t) => (
        <article key={String(t.id)}>
          <h3>Certificado #{String(t.id)}</h3>
          <ul>
            <li>Dono: <code>{t.dono}</code> (<a {...nova(cadeia.linkExplorador(t.dono, 'address'))}>Etherscan</a>)</li>
            <li>tokenURI: <code>{t.tokenURI}</code></li>
            <li>Travado (locked): {t.locked ? 'sim' : <strong className="ui-estado-falta">NÃO</strong>}</li>
            <li>
              Trava:{' '}
              {t.trava.reverteu
                ? `o site tentou transferir e foi recusado (${t.trava.erro ?? 'sem nome de erro'})`
                : <strong className="ui-estado-falta">NÃO recusou</strong>}
            </li>
            <li className="cadeia-acoes">
              <a {...nova(cadeia.linkExplorador(t.contrato, 'token'))}>Contrato do token</a>
              <Link className="cadeia-link" to={`/c/${t.contrato}/${t.id}`}>Página pública</Link>
            </li>
          </ul>
        </article>
      ))}
      {tokens && tokens.length > 0 && (conta ? (
        <KitEntrega kit={montarKit({
          equipe, contrato, dono: conta, linkExplorador: cadeia.linkExplorador(contrato, 'address'),
          cidArte: estado.cidArte, cidJson: estado.cidJson, tokens, origem,
        })} />
      ) : <p>Conecte a carteira para gerar o kit de entrega.</p>)}
    </section>
  );
}
