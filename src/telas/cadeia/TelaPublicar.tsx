import { useEffect, useRef, useState } from 'react';
import { formatEther } from 'viem';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import type { Custo } from '../../contracts/tipos';
import { mensagemErro } from './envio';
import type { PropsTela } from './props';

export const CHAVE_EQUIPE = 'espm.equipe';

function lerEquipe(): string {
  try { return localStorage.getItem(CHAVE_EQUIPE) ?? ''; } catch { return ''; }
}

// Se a tela desmontar com a MetaMask aberta (troca de passo), a publicação segue; isto impede um 2º Publicar ao voltar.
const publicando = { ativo: false, ouvintes: new Set<() => void>() };
const mudouPublicando = (ativo: boolean) => { publicando.ativo = ativo; publicando.ouvintes.forEach((f) => f()); };

export function TelaPublicar({ estado, atualizar }: PropsTela) {
  const [equipe, setEquipe] = useState(lerEquipe);
  const [custo, setCusto] = useState<Custo | null>(null);
  const [custoFalhou, setCustoFalhou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [outro, setOutro] = useState(false); // "publicar outro": única forma de liberar um 2º contrato
  const [erro, setErro] = useState<string | null>(null);
  const enviandoRef = useRef(false);
  const [, redesenhar] = useState(0);
  useEffect(() => {
    const f = () => redesenhar((n) => n + 1);
    publicando.ouvintes.add(f);
    return () => { publicando.ouvintes.delete(f); };
  }, []);
  const emCurso = enviando || publicando.ativo;
  const contrato = estado.contrato;
  const publicado = !!contrato && !outro;

  useEffect(() => {
    let vivo = true;
    cadeia.estimar('publicar').then((c) => vivo && setCusto(c), () => vivo && setCustoFalhou(true));
    return () => { vivo = false; };
  }, []);

  function mudarEquipe(v: string) {
    setEquipe(v);
    try { localStorage.setItem(CHAVE_EQUIPE, v); } catch { /* só exibição no kit */ }
  }

  async function publicar() {
    if (enviandoRef.current || publicando.ativo || publicado) return;
    enviandoRef.current = true;
    mudouPublicando(true);
    setEnviando(true);
    setErro(null);
    try {
      const r = await cadeia.publicar();
      atualizar({ contrato: r.contrato, resultados: [] }); // resultados antigos eram de outro contrato
      setOutro(false);
    } catch (e) {
      setErro(mensagemErro(e, true));
    } finally {
      enviandoRef.current = false;
      mudouPublicando(false);
      setEnviando(false);
    }
  }

  return (
    <section>
      <h2>Publicar o contrato</h2>
      <label htmlFor="equipe">Nome da equipe ou identificador (aparece só no kit de entrega)</label>
      <input id="equipe" value={equipe} onChange={(e) => mudarEquipe(e.target.value)} />
      {custo && (
        <p>
          Custo estimado: <strong>{formatEther(custo.custoWei)} ETH</strong> (Sepolia, dinheiro de teste).
          {custo.faltaWei > 0n && (
            <> <strong>Faltam {formatEther(custo.faltaWei)} ETH na sua carteira.</strong> Pegue no <a href={REDE.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e volte.</>
          )}
        </p>
      )}
      {custoFalhou && <p>Não consegui estimar o custo agora. A MetaMask vai mostrar o valor antes de você confirmar.</p>}
      {publicado ? (
        <div>
          <p>Contrato publicado em <code>{contrato}</code></p>
          <p><a href={cadeia.linkExplorador(contrato, 'address')} target="_blank" rel="noopener noreferrer">Ver no Etherscan</a></p>
          <button type="button" onClick={() => setOutro(true)}>Publicar outro contrato</button>
        </div>
      ) : (
        <div>
          {outro && <p role="alert">Isto cria um <strong>segundo</strong> contrato. O primeiro ({contrato}) continua existindo, mas o assistente passa a usar o novo.</p>}
          {emCurso && !enviando && <p role="status">Publicação em andamento: confirme ou recuse na MetaMask.</p>}
          <button type="button" onClick={() => void publicar()} disabled={emCurso}>
            {emCurso ? 'Publicando… confirme na MetaMask' : 'Publicar'}
          </button>
        </div>
      )}
      {erro && <p role="alert">{erro}</p>}
    </section>
  );
}
