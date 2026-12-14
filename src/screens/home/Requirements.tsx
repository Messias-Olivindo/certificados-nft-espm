import { Link } from 'react-router-dom';
import type { Session } from '../../contracts/session';
import { Blocker } from '../../ui/Blocker';
import { AlreadyHaveContract } from './AlreadyHaveContract';
import { ConnectBlocker } from './ConnectBlocker';
import { MODULES } from './modules';

// Bloqueios dos módulos Emitir e Prova: primeiro a carteira, depois o contrato. A conexão em si mora no painel do topo
// (que não desmonta), então o aviso "Conectado" e o "contrato descartado" não somem quando o bloqueio troca.
export function Requirements({ conexao: connection, contrato: contract }: Pick<Session, 'conexao' | 'contrato'>) {
  return (
    <>
      {!connection && <ConnectBlocker />}
      {connection && !contract && (
        <Blocker
          title="Antes, publique o contrato"
          text={MODULES.publicar.does}
          action={<Link className="botao botao-principal" to="/publicar">Ir para o passo 2: Publicar</Link>}
        />
      )}
      {!contract && <AlreadyHaveContract />}
    </>
  );
}
