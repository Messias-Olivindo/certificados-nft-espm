import { Link } from 'react-router-dom';
import { useSession } from '../../session/useSession';
import { Module } from '../../ui/Module';
import { IssueScreen } from '../chain';
import { IssueVerification } from '../chain/IssueVerification';
import { useVerificationOnEnter } from '../chain/useVerificationOnEnter';
import { MODULES } from './modules';
import { Requirements } from './Requirements';
import { useChainState } from './useChainState';

export function IssueModule() {
  const props = useChainState();
  const [session, updateSession] = useSession();
  const { conexao: connection, contrato: contract, arte: artwork } = session;
  // Trava (M1-1): a conferência dos códigos roda a cada entrada aqui; `arte.conferida` da Sessão não dispensa nada.
  const c = useVerificationOnEnter(artwork);
  const { title, does, needs } = MODULES.emitir;
  return (
    <Module title={title} does={does} needs={needs}>
      <Requirements conexao={connection} contrato={contract} />
      <IssueVerification
        c={c}
        onReleaseCodes={(a, j) => updateSession({ arte: { cidArte: a, cidJson: j, origem: 'colada', conferida: true } })}
      />
      {connection && contract && (
        <>
          <IssueScreen {...props} lockVerification={c.trava} />
          <p><Link className="botao" to="/prova">Ver a prova e o kit</Link></p>
        </>
      )}
    </Module>
  );
}
