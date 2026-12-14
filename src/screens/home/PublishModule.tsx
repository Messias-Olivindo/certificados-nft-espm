import { Link } from 'react-router-dom';
import { Connect } from '../../session/Connect';
import { Module } from '../../ui/Module';
import { PublishScreen } from '../chain';
import { AlreadyHaveContract } from './AlreadyHaveContract';
import { MODULES } from './modules';
import { useChainState } from './useChainState';

export function PublishModule() {
  const props = useChainState();
  const { conexao: connection, contrato: contract } = props.state;
  const { title, does, needs } = MODULES.publicar;
  return (
    <Module title={title} does={does} needs={needs}>
      <Connect />
      {connection && (
        <>
          <PublishScreen {...props} />
          <AlreadyHaveContract />
        </>
      )}
      {contract && <p><Link className={'botao' + (connection ? ' botao-principal' : '')} to="/emitir">Continuar: entregar aos membros</Link></p>}
    </Module>
  );
}
