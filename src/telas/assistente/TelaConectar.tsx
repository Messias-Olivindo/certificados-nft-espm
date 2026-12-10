import { useEffect, useRef, useState } from 'react';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import type { Custo, Endereco } from '../../contracts/tipos';
import { mensagemErro } from '../../metadado/erros';
import { abreviar, formatarEth } from '../../metadado/formato';
import type { EstadoAssistente } from './estado';

interface Props {
  estado: EstadoAssistente;
  atualizar: (p: Partial<EstadoAssistente>) => void;
  onContinuar: () => void;
  onContrato: (c: Endereco) => void;
  refazer: boolean;      // conta/rede mudou na MetaMask: conectar de novo
  onRefeito: () => void;
}

export function TelaConectar({ estado, atualizar, onContinuar, onContrato, refazer, onRefeito }: Props) {
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [custo, setCusto] = useState<Custo | null>(null);
  const [contratos, setContratos] = useState<Endereco[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const seq = useRef(0); // descarta resposta de uma conexão que já ficou velha (troca de conta no meio)
  const { conexao } = estado;

  useEffect(() => { if (refazer) { onRefeito(); void conectar(); } });

  async function conectar() {
    const minha = ++seq.current;
    setErro(null); setAviso(null); setOcupado(true); setCusto(null); setContratos([]);
    try {
      const c = await cadeia.conectar();
      if (minha !== seq.current) return;
      if (c.chainId !== REDE.chainId) {
        setErro(`Sua carteira está em outra rede. Troque para a ${REDE.nome} e clique de novo.`);
        return;
      }
      atualizar({ conexao: c });
      // O contrato guardado no navegador pode ser de outra carteira: só o veredito `ok:false` descarta (erro de rede não é veredito).
      if (estado.contrato) {
        const v = await cadeia.checarContrato(estado.contrato).catch(() => null);
        if (minha !== seq.current) return;
        if (v && !v.ok) {
          atualizar({ contrato: undefined, resultados: [] });
          setAviso('O contrato guardado neste navegador não é desta carteira e foi descartado.');
        }
      }
      let custo: Custo;
      try {
        custo = await cadeia.estimar('publicar');
      } catch {
        if (minha === seq.current) setErro('Conectei, mas não consegui calcular o custo. Tente de novo.');
        return;
      }
      const achados = await cadeia.recuperarContratos(c.conta).catch(() => []);
      if (minha !== seq.current) return;
      setCusto(custo); setContratos(achados);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      if (minha === seq.current) setOcupado(false);
    }
  }

  return (
    <section aria-labelledby="h1">
      <h2 id="h1">1 · Conectar a carteira</h2>
      <p>Use a MetaMask na rede {REDE.nome}. É uma rede de testes: o dinheiro não vale nada.</p>
      <button type="button" onClick={conectar} disabled={ocupado}>
        {ocupado ? 'Conectando…' : conexao ? 'Conectar de novo' : 'Conectar MetaMask'}
      </button>
      {erro && <p role="alert">{erro}</p>}
      {aviso && <p role="status">{aviso}</p>}
      {conexao && (
        <dl>
          <dt>Conta</dt><dd><code title={conexao.conta}>{abreviar(conexao.conta)}</code></dd>
          <dt>Rede</dt><dd>{REDE.nome}</dd>
          <dt>Saldo</dt><dd>{formatarEth(conexao.saldoWei)} SepoliaETH</dd>
        </dl>
      )}
      {conexao && custo && custo.faltaWei > 0n && (
        <p role="status">
          Faltam {formatarEth(custo.faltaWei)} SepoliaETH para publicar o contrato.{' '}
          <a href={REDE.faucet} target="_blank" rel="noreferrer">Pegue SepoliaETH grátis no faucet</a>.
        </p>
      )}
      {conexao && contratos.length > 0 && (
        <div>
          <p>Encontrei contratos seus de antes:</p>
          {contratos.map((c) => (
            <p key={c}><button type="button" onClick={() => onContrato(c)}>Continuar com o contrato {c}</button></p>
          ))}
        </div>
      )}
      {conexao && <p><button type="button" onClick={onContinuar}>Continuar: preparar o certificado</button></p>}
    </section>
  );
}
