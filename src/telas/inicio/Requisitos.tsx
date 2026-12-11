import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Sessao } from '../../contracts/sessao';
import { Conectar } from '../../sessao/Conectar';
import { JaTenhoContrato } from './JaTenhoContrato';

// Bloco "carteira + contrato" dos módulos Emitir e Prova. Conectar fica enquanto falta o contrato,
// para a lista "Encontrei contratos seus de antes" aparecer logo depois de conectar.
export function Requisitos({ conexao, contrato }: Pick<Sessao, 'conexao' | 'contrato'>) {
  // Decide uma vez, na abertura: se o Conectar sumisse quando conexão e contrato passam a existir, o aviso "Conectado" e o "contrato descartado" sumiriam junto.
  const [comConectar] = useState(!conexao || !contrato);
  return (
    <>
      {comConectar && <Conectar />}
      {!contrato && (
        <>
          <JaTenhoContrato />
          <p>Ainda não tem contrato? <Link to="/publicar" className="ui-link-alvo">Publicar o contrato</Link>.</p>
        </>
      )}
    </>
  );
}
