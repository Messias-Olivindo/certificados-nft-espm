import { Link } from 'react-router-dom';
import type { Sessao } from '../../contracts/sessao';
import { Conectar } from '../../sessao/Conectar';
import { JaTenhoContrato } from './JaTenhoContrato';

// Bloco "carteira + contrato" dos módulos Emitir e Prova. Conectar fica enquanto falta o contrato,
// para a lista "Encontrei contratos seus de antes" aparecer logo depois de conectar.
export function Requisitos({ conexao, contrato }: Pick<Sessao, 'conexao' | 'contrato'>) {
  return (
    <>
      {(!conexao || !contrato) && <Conectar />}
      {!contrato && (
        <>
          <JaTenhoContrato />
          <p>Ainda não tem contrato? <Link to="/publicar">Publicar o contrato</Link>.</p>
        </>
      )}
    </>
  );
}
