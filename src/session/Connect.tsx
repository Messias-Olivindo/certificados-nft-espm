import { useEffect, useId, useRef, useState } from 'react';
import { BaseError } from 'viem';
import { chain } from '../chain';
import { NETWORK } from '../chain/network';
import type { Cost, Address } from '../contracts/types';
import { messageError } from '../metadata/errors';
import { abbreviate, formatEth } from '../metadata/format';
import { TermHelp } from '../ui/TermHelp';
import { Notice } from '../ui/Notice';
import { Button } from '../ui/Button';
import { useWalletPanel } from '../ui/walletPanel';
import { save, saveContract, readSession } from './storage';
import { clearWalletChanged, useWalletChanged } from './wallet';
import { titleOfArtwork } from './titleOfArtwork';
import { useSession } from './useSession';

// Conectar a carteira: vive no painel do topo da casca. Lê e grava a Sessao direto.
export function Connect({ onContrato: onContract }: { onContrato?: (c: Address) => void }) {
  const [{ conexao: connection }] = useSession();
  const walletChanged = useWalletChanged();
  const title = useId();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [artworkDoubt, setArtworkDoubt] = useState<string | null>(null); // F7v1 P1-4: título da arte guardada que pode ser de outra equipe
  const [connected, setConnected] = useState<Address | null>(null);
  const [cost, setCost] = useState<Cost | null>(null);
  const [contract, setContract] = useState<Address[]>([]);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0); // descarta resposta de uma conexão que já ficou velha (troca de conta no meio)
  const { openPanel, holdPanel } = useWalletPanel();

  // Nenhum aviso nem pergunta pode ficar escondido: o painel abre quando aparece algo a dizer, e a pergunta da arte (P1-4) o segura aberto.
  useEffect(() => {
    if (walletChanged || error || notice || connected || artworkDoubt !== null || (cost && cost.faltaWei > 0n) || contract.length > 0) openPanel();
  }, [walletChanged, error, notice, connected, artworkDoubt, cost, contract, openPanel]);
  useEffect(() => {
    holdPanel(artworkDoubt !== null);
    return () => holdPanel(false);
  }, [artworkDoubt, holdPanel]);

  async function connect() {
    const my = ++seq.current;
    setError(null); setNotice(null); setArtworkDoubt(null); setConnected(null); setBusy(true); setCost(null); setContract([]);
    try {
      const c = await chain.conectar();
      if (my !== seq.current) return;
      if (c.chainId !== NETWORK.chainId) {
        setError(`Sua carteira está em outra rede. Troque para a ${NETWORK.nome} e clique de novo.`);
        return;
      }
      save({ conexao: c });
      setConnected(c.conta);
      clearWalletChanged();
      // O contrato guardado no navegador pode ser de outra carteira: só o veredito `ok:false` descarta (erro de rede não é veredito).
      const saved = readSession().contrato;
      if (saved) {
        const v = await chain.checarContrato(saved).catch(() => null);
        if (my !== seq.current) return;
        if (v && !v.ok) {
          save({ contrato: undefined, resultados: [] });
          setNotice('O contrato guardado neste navegador não é desta carteira e foi descartado.');
          const session = readSession();
          if (session.arte) setArtworkDoubt(titleOfArtwork(session)); // a arte e o título podem ser de outra equipe: pergunta, não apaga sozinho
        }
      }
      let estimate: Cost;
      try {
        estimate = await chain.estimar('publicar');
      } catch {
        if (my === seq.current) setError('Conectei, mas não consegui calcular o custo. Tente de novo.');
        return;
      }
      const findings = await chain.recuperarContratos(c.conta).catch(() => []);
      if (my !== seq.current) return;
      setCost(estimate); setContract(findings);
    } catch (e) {
      // shortcut: texto com letra acentuada = mensagem em português de cadeia.ts, mostrada como veio; BaseError do viem (RPC) leva URL e corpo do pedido, então cai no genérico mesmo acentuado. Troque por um código de erro se cadeia.ts passar a lançar mensagem sem acento.
      setError(e instanceof Error && !(e instanceof BaseError) && /[ãõçáàâéêíóôú]/i.test(e.message) ? e.message : messageError(e));
    } finally {
      if (my === seq.current) setBusy(false);
    }
  }

  function continueWith(c: Address) {
    saveContract(c);
    onContract?.(c);
  }

  return (
    <section aria-labelledby={title}>
      <h2 id={title}>Conectar a carteira</h2>
      <p>Use a <TermHelp termo="metamask" label="MetaMask" /> na rede <TermHelp termo="sepolia" label={NETWORK.nome} />. É uma rede de testes: o dinheiro não vale nada.</p>
      {walletChanged && <Notice type="info">Sua carteira ou rede mudou. Conecte de novo.</Notice>}
      <p>
        <Button variant={connection ? 'secundario' : 'principal'} onClick={connect} disabled={busy}>
          {busy ? 'Conectando…' : connection ? 'Conectar de novo' : 'Conectar MetaMask'}
        </Button>
      </p>
      {error && <Notice type="erro">{error}</Notice>}
      {connected && <Notice type="ok">Conectado: conta {abbreviate(connected)} na rede {NETWORK.nome}.</Notice>}
      {notice && <Notice type="info">{notice}</Notice>}
      {artworkDoubt !== null && (
        <Notice type="info">
          <p>A arte guardada ({artworkDoubt}) pode ser de outra equipe. É da sua?</p>
          <Button onClick={() => setArtworkDoubt(null)}>É nossa, manter</Button>{' '}
          <Button onClick={() => { save({ arte: undefined, campos: undefined }); setArtworkDoubt(null); }}>Não é, descartar a arte</Button>
        </Notice>
      )}
      {connection && (
        <dl>
          <dt>Conta</dt><dd><code title={connection.conta}>{abbreviate(connection.conta)}</code></dd>
          <dt>Rede</dt><dd>{NETWORK.nome}</dd>
          <dt>Saldo</dt><dd>{formatEth(connection.saldoWei)} SepoliaETH</dd>
        </dl>
      )}
      {connection && cost && cost.faltaWei > 0n && (
        <Notice type="info">
          Faltam {formatEth(cost.faltaWei)} SepoliaETH para publicar o contrato.{' '}
          <a href={NETWORK.faucet} target="_blank" rel="noreferrer">Pegue SepoliaETH grátis no faucet</a>.
        </Notice>
      )}
      {connection && contract.length > 0 && (
        <div>
          <p>Encontrei contratos seus de antes:</p>
          {contract.map((c) => (
            <p key={c}><Button onClick={() => continueWith(c)}>Continuar com o contrato {c}</Button></p>
          ))}
        </div>
      )}
    </section>
  );
}
