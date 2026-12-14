import { Link } from 'react-router-dom';
import { Module } from '../../ui/Module';
import { PublishScreen } from '../chain';
import { AlreadyHaveContract } from './AlreadyHaveContract';
import { ConnectBlocker } from './ConnectBlocker';
import { MODULES } from './modules';
import { useChainState } from './useChainState';

export function PublishModule() {
  const props = useChainState();
  const { conexao: connection, contrato: contract } = props.state;
  const { title, does, needs } = MODULES.publicar;
  return (
    <Module title={title} does={does} needs={needs}>
      {connection ? (
        <>
          <PublishScreen {...props} />
          <AlreadyHaveContract />
        </>
      ) : <ConnectBlocker />}
      {contract && <p><Link className={'botao' + (connection ? ' botao-principal' : '')} to="/emitir">Continuar: entregar aos membros</Link></p>}
    </Module>
  );
}
