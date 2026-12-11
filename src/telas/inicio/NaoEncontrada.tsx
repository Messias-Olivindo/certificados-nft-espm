import { Link } from 'react-router-dom';

export function NaoEncontrada() {
  return (
    <main className="ui-pagina">
      <h1>Página não encontrada</h1>
      <p>Esse endereço não existe neste site.</p>
      <p><Link className="ui-voltar" to="/">Voltar ao início</Link></p>
    </main>
  );
}
