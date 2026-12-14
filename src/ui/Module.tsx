import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { SessionPanel } from './SessionPanel';

interface Props {
  title: string;
  does: string;
  needs: string;
  children?: ReactNode;
}

// Moldura de página de módulo: título, o que faz, o que precisa, o conteúdo e a sessão ao lado.
export function Module({ title, does, needs, children }: Props) {
  return (
    <main className="ui-pagina">
      <p><Link className="ui-voltar" to="/">← Início</Link></p>
      <h1>{title}</h1>
      <p><strong>O que faz:</strong> {does}</p>
      <p><strong>O que precisa:</strong> {needs}</p>
      <p className="ui-nunca" role="note">Este site <strong>nunca</strong> pede sua frase de recuperação.</p>
      <div className="ui-colunas">
        <div className="ui-conteudo">{children}</div>
        <aside className="ui-lateral"><SessionPanel /></aside>
      </div>
    </main>
  );
}
