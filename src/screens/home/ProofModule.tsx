import { Module } from '../../ui/Module';
import { ProofScreen } from '../chain';
import { MODULES } from './modules';
import { Requirements } from './Requirements';
import { useChainState } from './useChainState';

export function ProofModule() {
  const props = useChainState();
  const { conexao: connection, contrato: contract } = props.state;
  const { title, does, needs } = MODULES.prova;
  return (
    <Module title={title} does={does} needs={needs}>
      <Requirements conexao={connection} contrato={contract} />
      {connection && contract && <ProofScreen {...props} />}
    </Module>
  );
}
