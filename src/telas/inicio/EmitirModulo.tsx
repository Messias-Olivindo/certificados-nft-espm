import { Link } from 'react-router-dom';
import { usarSessao } from '../../sessao/usarSessao';
import { Modulo } from '../../ui/Modulo';
import { TelaEmitir } from '../cadeia';
import { ConferenciaEmitir } from '../cadeia/ConferenciaEmitir';
import { usarConferenciaAoEntrar } from '../cadeia/usarConferenciaAoEntrar';
import { MODULOS } from './modulos';
import { Requisitos } from './Requisitos';
import { usarEstadoCadeia } from './usarEstadoCadeia';

export function EmitirModulo() {
  const props = usarEstadoCadeia();
  const [sessao, atualizarSessao] = usarSessao();
  const { conexao, contrato, arte } = sessao;
  // Trava (M1-1): a conferência dos códigos roda a cada entrada aqui; `arte.conferida` da Sessão não dispensa nada.
  const c = usarConferenciaAoEntrar(arte);
  const { titulo, faz, precisa } = MODULOS.emitir;
  return (
    <Modulo titulo={titulo} faz={faz} precisa={precisa}>
      <Requisitos conexao={conexao} contrato={contrato} />
      <ConferenciaEmitir
        c={c}
        aoLiberarCodigos={(a, j) => atualizarSessao({ arte: { cidArte: a, cidJson: j, origem: 'colada', conferida: true } })}
      />
      {conexao && contrato && (
        <>
          <TelaEmitir {...props} travaConferencia={c.trava} />
          <p><Link className="botao" to="/prova">Ver a prova e o kit</Link></p>
        </>
      )}
    </Modulo>
  );
}
