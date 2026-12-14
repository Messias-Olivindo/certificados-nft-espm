import { useId, useState } from 'react';
import { chain } from '../chain';
import { abbreviate } from '../metadata/format';
import { clearSession } from '../session/storage';
import { titleOfArtwork } from '../session/titleOfArtwork';
import { useSession } from '../session/useSession';
import { Button } from './Button';

export function SessionPanel() {
  const [session] = useSession();
  const { conexao: connection, contrato: contract, arte: artwork } = session;
  const title = useId();
  const [clean, setClean] = useState(false);
  // Conectou de novo: o aviso "Sessão limpa" já não é verdade. (Limpar derruba a conexão: só `conexao` presente apaga.)
  if (connection && clean) setClean(false);
  return (
    <section className="ui-sessao" aria-labelledby={title}>
      <h2 id={title}>Sua sessão</h2>
      <dl>
        <dt>Carteira</dt>
        <dd>{connection ? <code title={connection.conta}>{abbreviate(connection.conta)}</code> : '— não conectada'}</dd>
        <dt>Contrato</dt>
        <dd>
          {contract
            ? <a className="ui-link-alvo" href={chain.linkExplorador(contract, 'address')} target="_blank" rel="noopener noreferrer">{abbreviate(contract)}</a>
            : '— ainda não publicado'}
        </dd>
        <dt>Arte</dt>
        <dd>{artwork ? titleOfArtwork(session) : '—'}</dd>
      </dl>
      <Button className="botao-discreto" onClick={() => { clearSession(); setClean(true); }}>Limpar a sessão deste computador</Button>
      {clean && <p role="status">Sessão limpa neste computador.</p>}
    </section>
  );
}
