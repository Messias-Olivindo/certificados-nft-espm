import { Link } from 'react-router-dom';

// reloadDocument: /c/* pode estar embutida em outro site (sem DENY); navegar dentro do app o carregaria dentro do quadro. O documento novo (/) é recusado pelo frame-ancestors.
export function NaoEncontrada() {
  return (
    <main className="ui-pagina">
      <h1>Página não encontrada</h1>
      <p>Esse endereço não existe neste site.</p>
      <p><Link className="ui-voltar" to="/" reloadDocument>Voltar ao início</Link></p>
    </main>
  );
}
