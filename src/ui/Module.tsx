import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface Props {
  title: string;
  does: string;
  needs: string;
  children?: ReactNode;
}

// Moldura de página de módulo: título, o que faz, o que precisa e o conteúdo. Aviso da frase e sessão moram na casca.
export function Module({ title, does, needs, children }: Props) {
  return (
    <main className="ui-pagina">
      <p><Link className="ui-voltar" to="/">← Início</Link></p>
      <h1>{title}</h1>
      <p><strong>O que faz:</strong> {does}</p>
      <p><strong>O que precisa:</strong> {needs}</p>
      <div className="ui-conteudo">{children}</div>
    </main>
  );
}
