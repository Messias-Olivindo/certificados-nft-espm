import { useState } from 'react';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import type { Custo, Endereco } from '../../contracts/tipos';
import { abreviar, formatarEth } from '../../metadado/formato';
import type { EstadoAssistente } from './estado';

interface Props {
  estado: EstadoAssistente;
  atualizar: (p: Partial<EstadoAssistente>) => void;
  onContinuar: () => void;
  onContrato: (c: Endereco) => void;
}

export function TelaConectar({ estado, atualizar, onContinuar, onContrato }: Props) {
  const [erro, setErro] = useState<string | null>(null);
  const [custo, setCusto] = useState<Custo | null>(null);
  const [contratos, setContratos] = useState<Endereco[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const { conexao } = estado;

  async function conectar() {
    setErro(null); setOcupado(true);
    try {
      const c = await cadeia.conectar();
      if (c.chainId !== REDE.chainId) {
        setErro(`Sua carteira está em outra rede. Troque para a ${REDE.nome} e clique de novo.`);
        return;
      }
      atualizar({ conexao: c });
      setCusto(await cadeia.estimar('publicar'));
      setContratos(await cadeia.recuperarContratos(c.conta).catch(() => []));
    } catch (e) {
      setErro(`Não consegui conectar. Abra a MetaMask, aceite o pedido e tente de novo. (${e instanceof Error ? e.message : 'erro'})`);
    } finally {
      setOcupado(false);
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
      {contratos.length > 0 && (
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
