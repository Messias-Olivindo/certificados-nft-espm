import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usarSessao } from '../../sessao/usarSessao';
import { Aviso } from '../../ui/Aviso';
import { Modulo } from '../../ui/Modulo';
import { PainelCids } from '../assistente/PainelCids';
import { TelaEmitir } from '../cadeia';
import { MODULOS } from './modulos';
import { Requisitos } from './Requisitos';
import { usarEstadoCadeia } from './usarEstadoCadeia';

export function EmitirModulo() {
  const props = usarEstadoCadeia();
  const [sessao, atualizarSessao] = usarSessao();
  const [cidArte, setCidArte] = useState('');
  const { conexao, contrato, arte } = sessao;
  const { titulo, faz, precisa } = MODULOS.emitir;
  return (
    <Modulo titulo={titulo} faz={faz} precisa={precisa}>
      <Requisitos conexao={conexao} contrato={contrato} />
      {/* Trava: sem os dois CIDs conferidos, TelaEmitir não renderiza. */}
      {!arte?.conferida && (
        <>
          <Aviso tipo="info">Antes de emitir, confira os CIDs da arte e do JSON.</Aviso>
          <PainelCids
            cidArte={cidArte}
            setCidArte={setCidArte}
            mostrarCampoArte
            rotuloContinuar="Continuar: emitir certificados"
            onLiberado={(a, j) => atualizarSessao({ arte: { cidArte: a, cidJson: j, origem: 'colada', conferida: true } })}
          />
        </>
      )}
      {conexao && contrato && arte?.conferida && (
        <>
          <TelaEmitir {...props} />
          <p><Link className="botao" to="/prova">Ver a prova e o kit</Link></p>
        </>
      )}
    </Modulo>
  );
}
