import { useEffect, useMemo, useRef, useState } from 'react';
import { formatEther } from 'viem';
import { chain } from '../../chain';
import { NETWORK } from '../../chain/network';
import type { Address, IssuanceResult, IssuanceStatus } from '../../contracts/types';
import { TermHelp } from '../../ui/TermHelp';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { ConfirmDelivery } from './ConfirmDelivery';
import { CID_VALID, clearCid } from './cid';
import { SubmissionError } from './SubmissionError';
import { applyFailures, causeError, describeError, isUncertain, saveSubmission, readSubmission, merge, same, translateRow, type ScreenError } from './submission';
import type { ScreenProps } from './props';
import './chain.css';

const LABEL: Record<IssuanceStatus, string> = {
  pendente: 'enviando… confirme na MetaMask',
  emitido: 'emitido ✓',
  'pulado-ja-tem': 'já tinha o certificado: pulado',
  falhou: 'falhou',
};

// Se esta tela desmontar no meio do envio (troca de passo), o envio continua; isto impede um segundo.
const submissionInProgress = { ativo: false };

// Situação da linha: texto em português; o erro cru (inglês) só dentro de um <details>.
function Status({ r }: { r: IssuanceResult }) {
  const t = r.erro ? translateRow(r.erro) : null;
  return (
    <>
      {LABEL[r.status]}{t ? `: ${t.texto}` : ''}
      {t?.cru && <details><summary>detalhe técnico</summary><code>{t.cru}</code></details>}
    </>
  );
}

export function IssueScreen({ state, update, lockVerification }: ScreenProps) {
  const contract = state.contrato;
  const [text, setText] = useState('');
  // Linhas vêm do estado do assistente (o envio segue rodando se esta tela desmontar); o localStorage só cobre o recarregar da aba.
  const [recovered] = useState(() => readSubmission(contract));
  const rows = state.resultados.length ? state.resultados : recovered;
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<ScreenError | null>(null);
  const sendingRef = useRef(false); // duplo clique no mesmo tick: o estado ainda não atualizou
  // Folha de confirmação aberta: a lista de quem vai receber, como estava no clique do gatilho. Enquanto ela existe, nada é entregue.
  const [confirming, setConfirming] = useState<{ kind: 'issue' | 'retry'; targets: Address[] } | null>(null);
  // O código do lote é SÓ o da Sessão: quem o troca (e o confere nos gateways) é o painel "Já tenho os códigos (CID)".
  const cid = clearCid(state.cidJson);
  const cidOk = CID_VALID.test(cid);
  const v = useMemo(() => chain.validarEnderecos(text, contract), [text, contract]);

  // Aviso (não bloqueio) de saldo: o app estima 250.000 gas por emissão e a carteira pode pedir mais.
  const count = contract && v.erros.length === 0 ? v.validos.length : 0;
  const [balance, setBalance] = useState<{ quantos: number; faltaWei: bigint } | null>(null);
  useEffect(() => {
    if (count === 0) return;
    let live = true; // resposta atrasada (a lista mudou) é descartada
    Promise.resolve().then(() => chain.estimar({ emitir: count })).then(
      (c) => live && setBalance({ quantos: count, faltaWei: c?.faltaWei ?? 0n }),
      () => live && setBalance(null), // sem estimativa: não é bloqueio
    );
    return () => { live = false; };
  }, [count]);
  const missingWei = balance && balance.quantos === count && count > 0 ? balance.faltaWei : 0n;

  // pendente sem envio rodando, ou tx de situação desconhecida: o aluno confere antes de emitir de novo
  const interrupted = !sending && !submissionInProgress.ativo && rows.some((r) => r.status === 'pendente' || isUncertain(r));
  const blocked = sending || submissionInProgress.ativo || interrupted || rows.some((r) => r.status === 'pendente');
  const canIssue = !!contract && v.erros.length === 0 && v.validos.length > 0 && cidOk && !blocked && !lockVerification;
  const failed = rows.filter((r) => r.status === 'falhou' && !isUncertain(r)).map((r) => r.membro);

  async function run(targets: Address[], base: IssuanceResult[]) {
    if (sendingRef.current || !contract || targets.length === 0 || !cidOk || lockVerification) return;
    sendingRef.current = true;
    submissionInProgress.ativo = true;
    setSending(true);
    setNotice(null);
    let current = merge(base, targets.map((member) => ({ membro: member, status: 'pendente' as const })));
    const publish = () => { update({ resultados: current }); saveSubmission(contract, current); };
    publish();
    let closed = false;
    let final: IssuanceResult[] = [];
    let error: unknown;
    try {
      final = (await chain.emitir(contract, targets, `ipfs://${cid}`, (r) => {
        if (!closed) { current = merge(current, [r]); publish(); }
      })) ?? [];
    } catch (e) {
      error = e;
    }
    closed = true;
    current = applyFailures(merge(current, final), targets);
    submissionInProgress.ativo = false;
    sendingRef.current = false;
    setSending(false);
    publish();
    // Saldo que acaba no meio do lote (erro do envio ou linha "Saldo insuficiente"): estima só os que FALHARAM.
    const rowWithoutBalance = current.find((r) => targets.some((a) => same(a, r.membro)) && r.status === 'falhou' && r.erro && causeError(new Error(r.erro)) === 'saldo');
    const cause = error ?? (rowWithoutBalance ? new Error(rowWithoutBalance.erro) : undefined);
    const failed = current.filter((r) => r.status === 'falhou' && targets.some((a) => same(a, r.membro))).length;
    if (cause !== undefined) setNotice(await describeError(cause, false, () => chain.estimar({ emitir: Math.max(1, failed) })));
  }

  function issue() {
    const verification = chain.validarEnderecos(text, contract); // revalida na hora do clique
    if (verification.erros.length > 0 || verification.validos.length === 0) return;
    setConfirming({ kind: 'issue', targets: verification.validos });
  }

  // "Entregar agora": revalida de novo; se a lista mudou desde o clique, não entrega: fecha a folha e a tela mostra o estado atual.
  function confirmDelivery() {
    if (!confirming) return;
    if (blocked || lockVerification) { setConfirming(null); return; } // a tela travou com a folha aberta (outra aba, envio interrompido): não entrega
    const now = confirming.kind === 'issue' ? chain.validarEnderecos(text, contract) : { validos: failed, erros: [] };
    const unchanged = now.erros.length === 0 && now.validos.length === confirming.targets.length && now.validos.every((a, i) => same(a, confirming.targets[i]));
    setConfirming(null);
    // base = TODAS as linhas já conhecidas: a entrega mescla, não substitui (quem ficou fora desta lista continua contado no card do início)
    if (unchanged) void run(now.validos, rows);
  }

  function confirmInterruption() {
    const closed = rows.map((r): IssuanceResult => (r.status === 'pendente' || isUncertain(r) ? { membro: r.membro, status: 'falhou', erro: 'envio interrompido: conferido na Prova e kit', txHash: r.txHash } : r));
    update({ resultados: closed });
    if (contract) saveSubmission(contract, closed);
  }

  if (!contract) return <section><h2>Emitir certificados</h2><p>Antes, publique o contrato ou informe o endereço de um contrato seu.</p></section>;

  const total = v.validos.length;
  const label = sending ? 'Entregando…' : total === 0 ? 'Entregar aos membros' : `Entregar a ${total} ${total === 1 ? 'membro' : 'membros'}`;

  return (
    <section>
      <h2>Emitir certificados</h2>
      {interrupted && (
        <Notice type="erro">
          <p><strong>Um envio foi interrompido: confira o estado na Prova e kit (e no Etherscan) antes de entregar de novo.</strong></p>
          <label>
            <input type="checkbox" onChange={(e) => e.target.checked && confirmInterruption()} />
            {' '}Conferi na Prova e kit (e no Etherscan) e quero entregar de novo
          </label>
        </Notice>
      )}
      <label htmlFor="enderecos">Endereços das carteiras dos membros (um por linha)</label>
      <textarea id="enderecos" className="cadeia-textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} disabled={sending} />
      {v.erros.length > 0 && (
        <Notice type="erro">
          <p><strong>Corrija as linhas com erro para poder emitir. Nenhum certificado será emitido enquanto houver erro:</strong></p>
          <ul>{v.erros.map((e) => <li key={e.linha}>Linha {e.linha}: <code>{e.texto}</code>: {e.motivo}</li>)}</ul>
        </Notice>
      )}
      {total > 0 && (
        <div>
          <p>
            <strong>{total} {total === 1 ? 'endereço válido' : 'endereços válidos'} de {total + v.erros.length} {total + v.erros.length === 1 ? 'linha' : 'linhas'}.</strong>
            {v.erros.length === 0 && <> Vai emitir {total === 1 ? 'um certificado' : `${total} certificados`}, um para cada carteira abaixo. Confira com calma:</>}
          </p>
          <ol>{v.validos.map((m) => <li key={m}><code>{m}</code></li>)}</ol>
        </div>
      )}
      <Field label="CID do JSON deste lote" value={cid} readOnly />
      <TermHelp termo="cid" pergunta="O que é este código?" />
      {cid === '' && <Notice type="erro">Ainda não há código do JSON: crie a arte ou use "Já tenho os códigos (CID)".</Notice>}
      {cid !== '' && !cidOk && <Notice type="erro">O código guardado não parece certo (formato inválido). Troque pelo painel "Já tenho os códigos (CID)".</Notice>}
      {cidOk && <p>Endereço gravado em cada certificado: <code>ipfs://{cid}</code>. Depois de emitido, não dá para trocar. Para usar outro código, troque pelo painel "Já tenho os códigos (CID)", que confere antes.</p>}
      {missingWei > 0n && (
        <Notice
          type="erro"
          nextStep={<>pegue SepoliaETH grátis no <a className="cadeia-link" href={NETWORK.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e confira de novo.</>}
        >
          <strong>Faltam {formatEther(missingWei)} ETH na sua carteira para entregar a {count} {count === 1 ? 'membro' : 'membros'}.</strong>
        </Notice>
      )}
      <p>
        <Button variant="principal" onClick={issue} disabled={!canIssue} aria-describedby={lockVerification ? 'motivo-trava' : undefined}>
          {label}
        </Button>
        {lockVerification && <span id="motivo-trava" className="cadeia-motivo">{lockVerification}</span>}
      </p>
      {notice && <SubmissionError erro={notice} />}
      {rows.length > 0 && (
        <div aria-live="polite">
          <h3>Andamento</h3>
          <table className="cadeia-tabela">
            <thead><tr><th>Carteira</th><th>Situação</th><th>Transação</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.membro}>
                  <td><code>{r.membro}</code></td>
                  <td><Status r={r} /></td>
                  <td>{r.txHash ? <a className="cadeia-link" href={chain.linkExplorador(r.txHash, 'tx')} target="_blank" rel="noopener noreferrer">ver no Etherscan</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {failed.length > 0 && (
            <Button onClick={() => setConfirming({ kind: 'retry', targets: failed })} disabled={!cidOk || blocked || !!lockVerification}>
              Tentar de novo só os que falharam ({failed.length})
            </Button>
          )}
        </div>
      )}
      {confirming && <ConfirmDelivery count={confirming.targets.length} onConfirm={confirmDelivery} onCancel={() => setConfirming(null)} />}
    </section>
  );
}
