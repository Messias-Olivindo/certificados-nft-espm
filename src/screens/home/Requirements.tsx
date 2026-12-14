import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '../../contracts/session';
import { Connect } from '../../session/Connect';
import { AlreadyHaveContract } from './AlreadyHaveContract';

// Bloco "carteira + contrato" dos módulos Emitir e Prova. Conectar fica enquanto falta o contrato,
// para a lista "Encontrei contratos seus de antes" aparecer logo depois de conectar.
export function Requirements({ conexao: connection, contrato: contract }: Pick<Session, 'conexao' | 'contrato'>) {
  // Trava só para um lado: se o Conectar sumisse quando conexão e contrato passam a existir, o aviso "Conectado" e o "contrato descartado" sumiriam junto;
  // e se a conexão cair depois (MetaMask travada, outra conta), ele volta, com o aviso "a carteira mudou".
  const missing = !connection || !contract;
  const [alreadyShown, setAlreadyShown] = useState(missing);
  if (missing && !alreadyShown) setAlreadyShown(true);
  return (
    <>
      {alreadyShown && <Connect />}
      {!contract && (
        <>
          <AlreadyHaveContract />
          <p>Ainda não tem contrato? <Link to="/publicar" className="ui-link-alvo">Publicar o contrato</Link>.</p>
        </>
      )}
    </>
  );
}
