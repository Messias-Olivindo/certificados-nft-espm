import { useEffect, useRef, useState } from 'react';
import { cadeia } from '../../cadeia';
import type { TokenInfo } from '../../contracts/tipos';
import { KitEntrega } from '../../kit/KitEntrega';
import { montarKit } from '../../kit/montarKit';
import { CHAVE_EQUIPE } from './TelaPublicar';
import type { PropsTela } from './props';

const MSG_SOURCIFY = {
  verificado: 'Código verificado no Sourcify.',
  'ja-verificado': 'Esse código já estava verificado no Sourcify.',
  falhou: 'Não consegui verificar agora. Tente de novo em alguns minutos.',
} as const;

function nova(url: string) {
  return { href: url, target: '_blank', rel: 'noopener noreferrer' } as const;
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
      () => vivo && setErro('Não consegui ler os certificados agora. Tente de novo.'),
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
      <p>
        <a {...nova(cadeia.linkExplorador(contrato, 'address'))}>Contrato no Etherscan</a>{' · '}
        <a {...nova(cadeia.linkRemix(contrato))}>Abrir no Remix</a>{' · '}
        <a href={`/integracao?${params}`}>Levar para o seu sistema</a>
      </p>
      <button type="button" onClick={() => void verificar()} disabled={verificando}>Verificar código no Sourcify</button>
      {sourcify && <p role="status">{sourcify}</p>}
      {erro && <p role="alert">{erro} <button type="button" onClick={recarregar}>Tentar de novo</button></p>}
      {!tokens && !erro && <p>Lendo os certificados na blockchain…</p>}
      {tokens?.length === 0 && <p>Ainda não há certificados emitidos neste contrato.</p>}
      {tokens?.map((t) => (
        <article key={String(t.id)}>
          <h3>Certificado #{String(t.id)}</h3>
          <ul>
            <li>Dono: <code>{t.dono}</code> (<a {...nova(cadeia.linkExplorador(t.dono, 'address'))}>Etherscan</a>)</li>
            <li>tokenURI: <code>{t.tokenURI}</code></li>
            <li>Travado (locked): {t.locked ? 'sim' : <strong style={{ color: 'red' }}>NÃO</strong>}</li>
            <li>
              Trava:{' '}
              {t.trava.reverteu
                ? `o site tentou transferir e foi recusado (${t.trava.erro ?? 'sem nome de erro'})`
                : <strong style={{ color: 'red' }}>NÃO recusou</strong>}
            </li>
            <li>
              <a {...nova(cadeia.linkExplorador(t.contrato, 'token'))}>Contrato do token</a>{' · '}
              <a href={`/c/${t.contrato}/${t.id}`}>Página pública</a>
            </li>
          </ul>
        </article>
      ))}
      {tokens && tokens.length > 0 && (conta ? (
        <KitEntrega kit={montarKit({
          equipe, contrato, dono: conta, linkExplorador: cadeia.linkExplorador(contrato, 'address'),
          cidArte: estado.cidArte, cidJson: estado.cidJson, tokens, origem,
        })} />
      ) : <p>Conecte a carteira (passo 1) para gerar o kit de entrega.</p>)}
    </section>
  );
}
