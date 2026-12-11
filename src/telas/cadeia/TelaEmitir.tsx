import { useEffect, useMemo, useRef, useState } from 'react';
import { formatEther } from 'viem';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import type { Endereco, ResultadoEmissao, StatusEmissao } from '../../contracts/tipos';
import { AjudaTermo } from '../../ui/AjudaTermo';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CID_VALIDO, limparCid } from './cid';
import { ErroEnvio } from './ErroEnvio';
import { aplicarFalhas, causaErro, descreverErro, ehIncerto, guardarEnvio, lerEnvio, mesclar, mesmo, traduzirLinha, type ErroTela } from './envio';
import type { PropsTela } from './props';
import './cadeia.css';

const ROTULO: Record<StatusEmissao, string> = {
  pendente: 'enviando… confirme na MetaMask',
  emitido: 'emitido ✓',
  'pulado-ja-tem': 'já tinha o certificado: pulado',
  falhou: 'falhou',
};

// Se esta tela desmontar no meio do envio (troca de passo), o envio continua; isto impede um segundo.
const envioEmCurso = { ativo: false };

// Situação da linha: texto em português; o erro cru (inglês) só dentro de um <details>.
function Situacao({ r }: { r: ResultadoEmissao }) {
  const t = r.erro ? traduzirLinha(r.erro) : null;
  return (
    <>
      {ROTULO[r.status]}{t ? `: ${t.texto}` : ''}
      {t?.cru && <details><summary>detalhe técnico</summary><code>{t.cru}</code></details>}
    </>
  );
}

export function TelaEmitir({ estado, atualizar, travaConferencia }: PropsTela) {
  const contrato = estado.contrato;
  const [texto, setTexto] = useState('');
  // Linhas vêm do estado do assistente (o envio segue rodando se esta tela desmontar); o localStorage só cobre o recarregar da aba.
  const [recuperados] = useState(() => lerEnvio(contrato));
  const linhas = estado.resultados.length ? estado.resultados : recuperados;
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<ErroTela | null>(null);
  const enviandoRef = useRef(false); // duplo clique no mesmo tick: o estado ainda não atualizou
  // O código do lote é SÓ o da Sessão: quem o troca (e o confere nos gateways) é o painel "Já tenho os códigos (CID)".
  const cid = limparCid(estado.cidJson);
  const cidOk = CID_VALIDO.test(cid);
  const v = useMemo(() => cadeia.validarEnderecos(texto, contrato), [texto, contrato]);

  // Aviso (não bloqueio) de saldo: o app estima 250.000 gas por emissão e a carteira pode pedir mais.
  const quantos = contrato && v.erros.length === 0 ? v.validos.length : 0;
  const [saldo, setSaldo] = useState<{ quantos: number; faltaWei: bigint } | null>(null);
  useEffect(() => {
    if (quantos === 0) return;
    let vivo = true; // resposta atrasada (a lista mudou) é descartada
    Promise.resolve().then(() => cadeia.estimar({ emitir: quantos })).then(
      (c) => vivo && setSaldo({ quantos, faltaWei: c?.faltaWei ?? 0n }),
      () => vivo && setSaldo(null), // sem estimativa: não é bloqueio
    );
    return () => { vivo = false; };
  }, [quantos]);
  const faltaWei = saldo && saldo.quantos === quantos && quantos > 0 ? saldo.faltaWei : 0n;

  // pendente sem envio rodando, ou tx de situação desconhecida: o aluno confere antes de emitir de novo
  const interrompido = !enviando && !envioEmCurso.ativo && linhas.some((r) => r.status === 'pendente' || ehIncerto(r));
  const bloqueado = enviando || envioEmCurso.ativo || interrompido || linhas.some((r) => r.status === 'pendente');
  const podeEmitir = !!contrato && v.erros.length === 0 && v.validos.length > 0 && cidOk && !bloqueado && !travaConferencia;
  const falhados = linhas.filter((r) => r.status === 'falhou' && !ehIncerto(r)).map((r) => r.membro);

  async function executar(alvos: Endereco[], base: ResultadoEmissao[]) {
    if (enviandoRef.current || !contrato || alvos.length === 0 || !cidOk || travaConferencia) return;
    enviandoRef.current = true;
    envioEmCurso.ativo = true;
    setEnviando(true);
    setAviso(null);
    let atual = mesclar(base, alvos.map((membro) => ({ membro, status: 'pendente' as const })));
    const publicar = () => { atualizar({ resultados: atual }); guardarEnvio(contrato, atual); };
    publicar();
    let encerrado = false;
    let finais: ResultadoEmissao[] = [];
    let erro: unknown;
    try {
      finais = (await cadeia.emitir(contrato, alvos, `ipfs://${cid}`, (r) => {
        if (!encerrado) { atual = mesclar(atual, [r]); publicar(); }
      })) ?? [];
    } catch (e) {
      erro = e;
    }
    encerrado = true;
    atual = aplicarFalhas(mesclar(atual, finais), alvos);
    envioEmCurso.ativo = false;
    enviandoRef.current = false;
    setEnviando(false);
    publicar();
    // Saldo que acaba no meio do lote (erro do envio ou linha "Saldo insuficiente"): estima só os que FALHARAM.
    const linhaSemSaldo = atual.find((r) => alvos.some((a) => mesmo(a, r.membro)) && r.status === 'falhou' && r.erro && causaErro(new Error(r.erro)) === 'saldo');
    const causa = erro ?? (linhaSemSaldo ? new Error(linhaSemSaldo.erro) : undefined);
    const falharam = atual.filter((r) => r.status === 'falhou' && alvos.some((a) => mesmo(a, r.membro))).length;
    if (causa !== undefined) setAviso(await descreverErro(causa, false, () => cadeia.estimar({ emitir: Math.max(1, falharam) })));
  }

  function emitir() {
    const conf = cadeia.validarEnderecos(texto, contrato); // revalida na hora do clique
    if (conf.erros.length > 0 || conf.validos.length === 0) return;
    // base = TODAS as linhas já conhecidas: a entrega mescla, não substitui (quem ficou fora desta lista continua contado no card do início)
    void executar(conf.validos, linhas);
  }

  function confirmarInterrupcao() {
    const fechado = linhas.map((r): ResultadoEmissao => (r.status === 'pendente' || ehIncerto(r) ? { membro: r.membro, status: 'falhou', erro: 'envio interrompido: conferido na Prova e kit', txHash: r.txHash } : r));
    atualizar({ resultados: fechado });
    if (contrato) guardarEnvio(contrato, fechado);
  }

  if (!contrato) return <section><h2>Emitir certificados</h2><p>Antes, publique o contrato ou informe o endereço de um contrato seu.</p></section>;

  const total = v.validos.length;
  const rotulo = enviando ? 'Entregando…' : total === 0 ? 'Entregar aos membros' : `Entregar a ${total} ${total === 1 ? 'membro' : 'membros'}`;

  return (
    <section>
      <h2>Emitir certificados</h2>
      {interrompido && (
        <Aviso tipo="erro">
          <p><strong>Um envio foi interrompido: confira o estado na Prova e kit (e no Etherscan) antes de entregar de novo.</strong></p>
          <label>
            <input type="checkbox" onChange={(e) => e.target.checked && confirmarInterrupcao()} />
            {' '}Conferi na Prova e kit (e no Etherscan) e quero entregar de novo
          </label>
        </Aviso>
      )}
      <label htmlFor="enderecos">Endereços das carteiras dos membros (um por linha)</label>
      <textarea id="enderecos" className="cadeia-textarea" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} disabled={enviando} />
      {v.erros.length > 0 && (
        <Aviso tipo="erro">
          <p><strong>Corrija as linhas com erro para poder emitir. Nenhum certificado será emitido enquanto houver erro:</strong></p>
          <ul>{v.erros.map((e) => <li key={e.linha}>Linha {e.linha}: <code>{e.texto}</code>: {e.motivo}</li>)}</ul>
        </Aviso>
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
      <Campo rotulo="CID do JSON deste lote" value={cid} readOnly />
      <AjudaTermo termo="cid" />
      {cid === '' && <Aviso tipo="erro">Ainda não há código do JSON: crie a arte ou use "Já tenho os códigos (CID)".</Aviso>}
      {cid !== '' && !cidOk && <Aviso tipo="erro">O código guardado não parece certo (formato inválido). Troque pelo painel "Já tenho os códigos (CID)".</Aviso>}
      {cidOk && <p>Endereço gravado em cada certificado: <code>ipfs://{cid}</code>. Depois de emitido, não dá para trocar. Para usar outro código, troque pelo painel "Já tenho os códigos (CID)", que confere antes.</p>}
      {faltaWei > 0n && (
        <Aviso
          tipo="erro"
          proximoPasso={<>pegue SepoliaETH grátis no <a className="cadeia-link" href={REDE.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e confira de novo.</>}
        >
          <strong>Faltam {formatEther(faltaWei)} ETH na sua carteira para entregar a {quantos} {quantos === 1 ? 'membro' : 'membros'}.</strong>
        </Aviso>
      )}
      <p>
        <Botao variante="principal" onClick={emitir} disabled={!podeEmitir} aria-describedby={travaConferencia ? 'motivo-trava' : undefined}>
          {rotulo}
        </Botao>
        {travaConferencia && <span id="motivo-trava" className="cadeia-motivo">{travaConferencia}</span>}
      </p>
      {aviso && <ErroEnvio erro={aviso} />}
      {linhas.length > 0 && (
        <div aria-live="polite">
          <h3>Andamento</h3>
          <table className="cadeia-tabela">
            <thead><tr><th>Carteira</th><th>Situação</th><th>Transação</th></tr></thead>
            <tbody>
              {linhas.map((r) => (
                <tr key={r.membro}>
                  <td><code>{r.membro}</code></td>
                  <td><Situacao r={r} /></td>
                  <td>{r.txHash ? <a className="cadeia-link" href={cadeia.linkExplorador(r.txHash, 'tx')} target="_blank" rel="noopener noreferrer">ver no Etherscan</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {falhados.length > 0 && (
            <Botao onClick={() => void executar(falhados, linhas)} disabled={!cidOk || bloqueado || !!travaConferencia}>
              Tentar de novo só os que falharam ({falhados.length})
            </Botao>
          )}
        </div>
      )}
    </section>
  );
}
