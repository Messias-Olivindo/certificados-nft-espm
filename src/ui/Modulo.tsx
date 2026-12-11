import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PainelSessao } from './PainelSessao';

interface Props {
  titulo: string;
  faz: string;
  precisa: string;
  children?: ReactNode;
}

// Moldura de página de módulo: título, o que faz, o que precisa, o conteúdo e a sessão ao lado.
export function Modulo({ titulo, faz, precisa, children }: Props) {
  return (
    <main className="ui-pagina">
      <p><Link className="ui-voltar" to="/">← Início</Link></p>
      <h1>{titulo}</h1>
      <p><strong>O que faz:</strong> {faz}</p>
      <p><strong>O que precisa:</strong> {precisa}</p>
      <p className="ui-nunca" role="note">Este site <strong>nunca</strong> pede sua frase de recuperação.</p>
      <div className="ui-colunas">
        <div className="ui-conteudo">{children}</div>
        <aside className="ui-lateral"><PainelSessao /></aside>
      </div>
    </main>
  );
}
