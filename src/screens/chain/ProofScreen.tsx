import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { chain } from '../../chain';
import type { TokenInfo } from '../../contracts/types';
import { DeliveryKit } from '../../kit/DeliveryKit';
import { buildKit } from '../../kit/buildKit';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import type { ScreenProps } from './props';
import { KEY_TEAM } from './traces';
import './chain.css';

const MSG_SOURCIFY = {
  verificado: 'Código verificado no Sourcify.',
  'ja-verificado': 'Esse código já estava verificado no Sourcify.',
  falhou: 'Não consegui verificar agora. Tente de novo em alguns minutos.',
} as const;

function nova(url: string) {
  return { className: 'cadeia-link', href: url, target: '_blank', rel: 'noopener noreferrer' } as const;
}

export function ProofScreen({ state }: ScreenProps) {
  const contract = state.contrato;
  const [tokens, setTokens] = useState<TokenInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sourcify, setSourcify] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const verifyingRef = useRef(false);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!contract) return;
    let live = true;
    chain.listarTokens(contract).then(
      (t) => live && setTokens(t),
      () => live && setError('Não consegui ler os certificados agora.'),
    );
    return () => { live = false; };
  }, [contract, attempt]);

  const reload = () => { setError(null); setTokens(null); setAttempt((n) => n + 1); };

  async function verify() {
    if (verifyingRef.current || !contract) return;
    verifyingRef.current = true;
    setVerifying(true);
    try { setSourcify(MSG_SOURCIFY[await chain.verificarSourcify(contract)]); }
    catch { setSourcify(MSG_SOURCIFY.falhou); }
    finally { verifyingRef.current = false; setVerifying(false); }
  }

if (!contract) return <section><h2>Prova</h2><p>Publique o contrato e emita os certificados para ver a prova.</p></section>;

  const team = (() => { try { return localStorage.getItem(KEY_TEAM) ?? ''; } catch { return ''; } })();
  const account = state.conexao?.conta;
  const origin = window.location.origin;
  const params = new URLSearchParams({ contrato: contract, ...(state.cidJson ? { cid: state.cidJson } : {}) });

  return (
    <section>
      <h2>Prova</h2>
      <p className="cadeia-acoes">
        <a {...nova(chain.linkExplorador(contract, 'address'))}>Contrato no Etherscan</a>
        <a {...nova(chain.linkRemix(contract))}>Abrir no Remix</a>
        <Link className="cadeia-link" to={`/integracao?${params}`}>Mostrar no seu site</Link>
      </p>
      <p><Button onClick={() => void verify()} disabled={verifying}>Verificar código no Sourcify</Button></p>
      {sourcify && <Notice type={sourcify === MSG_SOURCIFY.falhou ? 'erro' : 'ok'}>{sourcify}</Notice>}
      {error && (
        <Notice type="erro" nextStep={<>confira a sua internet e clique em <Button onClick={reload}>Tentar de novo</Button></>}>
          {error}
        </Notice>
      )}
      {!tokens && !error && <p>Lendo os certificados na blockchain…</p>}
      {tokens?.length === 0 && <p>Ainda não há certificados emitidos neste contrato.</p>}
      {tokens?.map((t) => (
        <article key={String(t.id)}>
          <h3>Certificado #{String(t.id)}</h3>
          <ul>
            <li>Dono: <code>{t.dono}</code> (<a {...nova(chain.linkExplorador(t.dono, 'address'))}>Etherscan</a>)</li>
            <li>tokenURI: <code>{t.tokenURI}</code></li>
            <li>Travado (locked): {t.locked ? 'sim' : <strong className="ui-estado-falta">NÃO</strong>}</li>
            <li>
              Trava:{' '}
              {t.trava.reverteu
                ? `o site tentou transferir e foi recusado (${t.trava.erro ?? 'sem nome de erro'})`
                : <strong className="ui-estado-falta">NÃO recusou</strong>}
            </li>
            <li className="cadeia-acoes">
              <a {...nova(chain.linkExplorador(t.contrato, 'token'))}>Contrato do token</a>
              <Link className="cadeia-link" to={`/c/${t.contrato}/${t.id}`}>Página pública</Link>
            </li>
          </ul>
        </article>
      ))}
      {tokens && tokens.length > 0 && (account ? (
        <DeliveryKit kit={buildKit({
          equipe: team, contrato: contract, dono: account, linkExplorador: chain.linkExplorador(contract, 'address'),
          cidArte: state.cidArte, cidJson: state.cidJson, tokens, origem: origin,
        })} />
      ) : <p>Conecte a carteira para gerar o kit de entrega.</p>)}
    </section>
  );
}
