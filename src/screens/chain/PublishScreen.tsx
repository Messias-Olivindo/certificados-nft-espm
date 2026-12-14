import { useEffect, useRef, useState } from 'react';
import { formatEther } from 'viem';
import { chain } from '../../chain';
import { NETWORK } from '../../chain/network';
import type { Cost } from '../../contracts/types';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { SubmissionError } from './SubmissionError';
import { describeError, type ScreenError } from './submission';
import type { ScreenProps } from './props';
import { KEY_TEAM } from './traces';
import './chain.css';

const WAITS_ESTIMATE_MS = [300, 1000, 3000];

function readTeam(): string {
  try { return localStorage.getItem(KEY_TEAM) ?? ''; } catch { return ''; }
}

// Se a tela desmontar com a MetaMask aberta (troca de passo), a publicação segue; isto impede um 2º Publicar ao voltar.
const publishing = { ativo: false, ouvintes: new Set<() => void>() };
const changedPublishing = (active: boolean) => { publishing.ativo = active; publishing.ouvintes.forEach((f) => f()); };

export function PublishScreen({ state, update }: ScreenProps) {
  const [team, setTeam] = useState(readTeam);
  const [cost, setCost] = useState<Cost | null>(null);
  const [costFailed, setCostFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [other, setOther] = useState(false); // "publicar outro": única forma de liberar um 2º contrato
  const [error, setError] = useState<ScreenError | null>(null);
  const sendingRef = useRef(false);
  const [, redraw] = useState(0);
  useEffect(() => {
    const f = () => redraw((n) => n + 1);
    publishing.ouvintes.add(f);
    return () => { publishing.ouvintes.delete(f); };
  }, []);
  const inProgress = sending || publishing.ativo;
  const contract = state.contrato;
  const published = !!contract && !other;

  const [roundBalance, setRoundBalance] = useState(0); // "Conferir meu saldo de novo": refaz a estimativa
  // Depois de recarregar, a tela abre antes de a Sessão devolver a conta à cadeia (src/session/carteira.ts reconfirma de forma assíncrona):
  // o 1º estimar falha com "Conecte a MetaMask". Refaz quando a conexão muda e tenta de novo algumas vezes, sem tocar em src/chain/.
  const account = state.conexao?.conta;
  const chainId = state.conexao?.chainId;
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let n = 0;
    const estimate = () => chain.estimar('publicar').then(
      (c) => { if (live) { setCost(c); setCostFailed(false); } },
      () => {
        if (!live) return;
        setCost(null); setCostFailed(true); // o aviso aparece já; some se uma nova tentativa der certo
        if (n < WAITS_ESTIMATE_MS.length) timer = setTimeout(estimate, WAITS_ESTIMATE_MS[n++]);
      },
    );
    void estimate();
    return () => { live = false; clearTimeout(timer); };
  }, [roundBalance, account, chainId]);
  const withoutBalance = !!cost && cost.faltaWei > 0n; // estimativa que falhou não trava (a MetaMask mostra o valor)

  function changeTeam(v: string) {
    setTeam(v);
    try { localStorage.setItem(KEY_TEAM, v); } catch { /* só exibição no kit */ }
  }

  async function publish() {
    if (sendingRef.current || publishing.ativo || published) return;
    sendingRef.current = true;
    changedPublishing(true);
    setSending(true);
    setError(null);
    let failure: unknown;
    let failed = false;
    try {
      const r = await chain.publicar();
      update({ contrato: r.contrato, resultados: [] }); // resultados antigos eram de outro contrato
      setOther(false);
    } catch (e) {
      failure = e;
      failed = true;
    } finally {
      sendingRef.current = false;
      changedPublishing(false);
      setSending(false);
    }
    // depois de destravar o botão: saldo curto consulta a cadeia (quanto falta) e não pode prender a tela
    if (failed) setError(await describeError(failure, true, () => chain.estimar('publicar')));
  }

  return (
    <section>
      <h2>Publicar o contrato</h2>
      <Field label="Nome da equipe ou identificador (aparece só no kit de entrega)" value={team} onChange={(e) => changeTeam(e.target.value)} />
      {cost && (
        <>
          <p>Custo estimado: <strong>{formatEther(cost.custoWei)} ETH</strong> ({NETWORK.nome}).</p>
          {cost.faltaWei > 0n && (
            <Notice
              type="erro"
              nextStep={<>pegue no <a className="cadeia-link" href={NETWORK.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e volte.</>}
            >
              <strong>Faltam {formatEther(cost.faltaWei)} ETH na sua carteira.</strong>
              {' '}<Button onClick={() => setRoundBalance((n) => n + 1)}>Conferir meu saldo de novo</Button>
            </Notice>
          )}
        </>
      )}
      {costFailed && <Notice type="info">Não consegui estimar o custo agora. A MetaMask vai mostrar o valor antes de você confirmar.</Notice>}
      {published ? (
        <div>
          <p>Contrato publicado em <code>{contract}</code></p>
          <p><a className="cadeia-link" href={chain.linkExplorador(contract, 'address')} target="_blank" rel="noopener noreferrer">Ver no Etherscan</a></p>
          <Button onClick={() => setOther(true)}>Publicar outro contrato</Button>
        </div>
      ) : (
        <div>
          {other && <Notice type="erro">Isto cria um <strong>segundo</strong> contrato. O primeiro ({contract}) continua existindo, mas o site passa a usar o novo.</Notice>}
          {inProgress && !sending && <Notice type="info">Publicação em andamento: confirme ou recuse na MetaMask.</Notice>}
          {/* 1 principal por tela: com contrato já publicado, o principal é o link "Continuar" do módulo */}
          <Button variant={contract ? 'secundario' : 'principal'} onClick={() => void publish()} disabled={inProgress || withoutBalance} aria-describedby={withoutBalance ? 'motivo-saldo' : undefined}>
            {inProgress ? 'Publicando… confirme na MetaMask' : 'Publicar meu contrato'}
          </Button>
          {withoutBalance && <span id="motivo-saldo" className="cadeia-motivo">Sem SepoliaETH suficiente para a taxa: pegue no faucet (aviso acima) e confira o saldo de novo.</span>}
        </div>
      )}
      {error && <SubmissionError erro={error} />}
    </section>
  );
}
