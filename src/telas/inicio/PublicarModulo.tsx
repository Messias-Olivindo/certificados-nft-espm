import { Link } from 'react-router-dom';
import { Conectar } from '../../sessao/Conectar';
import { Modulo } from '../../ui/Modulo';
import { TelaPublicar } from '../cadeia';
import { JaTenhoContrato } from './JaTenhoContrato';
import { MODULOS } from './modulos';
import { usarEstadoCadeia } from './usarEstadoCadeia';

export function PublicarModulo() {
  const props = usarEstadoCadeia();
  const { conexao, contrato } = props.estado;
  const { titulo, faz, precisa } = MODULOS.publicar;
  return (
    <Modulo titulo={titulo} faz={faz} precisa={precisa}>
      <Conectar />
      {conexao && (
        <>
          <TelaPublicar {...props} />
          <JaTenhoContrato />
        </>
      )}
      {contrato && <p><Link className={'botao' + (conexao ? ' botao-principal' : '')} to="/emitir">Continuar: entregar aos membros</Link></p>}
    </Modulo>
  );
}
