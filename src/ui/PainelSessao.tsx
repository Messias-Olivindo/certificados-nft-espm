import { useId, useState } from 'react';
import { cadeia } from '../cadeia';
import { abreviar } from '../metadado/formato';
import { limparSessao } from '../sessao/armazenamento';
import { tituloDaArte } from '../sessao/tituloDaArte';
import { usarSessao } from '../sessao/usarSessao';
import { Botao } from './Botao';

export function PainelSessao() {
  const [sessao] = usarSessao();
  const { conexao, contrato, arte } = sessao;
  const titulo = useId();
  const [limpa, setLimpa] = useState(false);
  // Conectou de novo: o aviso "Sessão limpa" já não é verdade. (Limpar derruba a conexão: só `conexao` presente apaga.)
  if (conexao && limpa) setLimpa(false);
  return (
    <section className="ui-sessao" aria-labelledby={titulo}>
      <h2 id={titulo}>Sua sessão</h2>
      <dl>
        <dt>Carteira</dt>
        <dd>{conexao ? <code title={conexao.conta}>{abreviar(conexao.conta)}</code> : '— não conectada'}</dd>
        <dt>Contrato</dt>
        <dd>
          {contrato
            ? <a className="ui-link-alvo" href={cadeia.linkExplorador(contrato, 'address')} target="_blank" rel="noopener noreferrer">{abreviar(contrato)}</a>
            : '— ainda não publicado'}
        </dd>
        <dt>Arte</dt>
        <dd>{arte ? tituloDaArte(sessao) : '—'}</dd>
      </dl>
      <Botao className="botao-discreto" onClick={() => { limparSessao(); setLimpa(true); }}>Limpar a sessão deste computador</Botao>
      {limpa && <p role="status">Sessão limpa neste computador.</p>}
    </section>
  );
}
