import { Modulo } from '../../ui/Modulo';
import { TelaProva } from '../cadeia';
import { MODULOS } from './modulos';
import { Requisitos } from './Requisitos';
import { usarEstadoCadeia } from './usarEstadoCadeia';

export function ProvaModulo() {
  const props = usarEstadoCadeia();
  const { conexao, contrato } = props.estado;
  const { titulo, faz, precisa } = MODULOS.prova;
  return (
    <Modulo titulo={titulo} faz={faz} precisa={precisa}>
      <Requisitos conexao={conexao} contrato={contrato} />
      {conexao && contrato && <TelaProva {...props} />}
    </Modulo>
  );
}
