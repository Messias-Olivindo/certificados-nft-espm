import { useMemo, useRef, useState } from 'react';
import { cadeia } from '../../cadeia';
import type { Endereco, ResultadoEmissao, StatusEmissao } from '../../contracts/tipos';
import { CID_VALIDO, limparCid } from './cid';
import { aplicarFalhas, ehIncerto, guardarEnvio, lerEnvio, mensagemErro, mesclar } from './envio';
import type { PropsTela } from './props';

const ROTULO: Record<StatusEmissao, string> = {
  pendente: 'enviando… confirme na MetaMask',
  emitido: 'emitido ✓',
  'pulado-ja-tem': 'já tinha o certificado: pulado',
  falhou: 'falhou',
};

// Se esta tela desmontar no meio do envio (troca de passo), o envio continua; isto impede um segundo.
const envioEmCurso = { ativo: false };

export function TelaEmitir({ estado, atualizar }: PropsTela) {
  const contrato = estado.contrato;
  const [texto, setTexto] = useState('');
  const [cidBruto, setCidBruto] = useState(estado.cidJson ?? '');
  // Linhas vêm do estado do assistente (o envio segue rodando se esta tela desmontar); o localStorage só cobre o recarregar da aba.
  const [recuperados] = useState(() => lerEnvio(contrato));
  const linhas = estado.resultados.length ? estado.resultados : recuperados;
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const enviandoRef = useRef(false); // duplo clique no mesmo tick: o estado ainda não atualizou
  const [cidConfirmado, setCidConfirmado] = useState(''); // CID que o aluno marcou como "abri e funciona"
  const cid = limparCid(cidBruto);
  const cidOk = CID_VALIDO.test(cid);
  // CID diferente do que foi conferido nos gateways (passo 2): se estiver errado, o lote inteiro sai quebrado e não tem conserto.
  const cidNaoConferido = cidOk && cid !== limparCid(estado.cidJson);
  const cidSemConfirmar = cidNaoConferido && cidConfirmado !== cid;
  const v = useMemo(() => cadeia.validarEnderecos(texto, contrato), [texto, contrato]);

  // pendente sem envio rodando, ou tx de situação desconhecida: o aluno confere antes de emitir de novo
  const interrompido = !enviando && !envioEmCurso.ativo && linhas.some((r) => r.status === 'pendente' || ehIncerto(r));
  const bloqueado = enviando || envioEmCurso.ativo || interrompido || linhas.some((r) => r.status === 'pendente');
  const podeEmitir = !!contrato && v.erros.length === 0 && v.validos.length > 0 && cidOk && !cidSemConfirmar && !bloqueado;
  const falhados = linhas.filter((r) => r.status === 'falhou' && !ehIncerto(r)).map((r) => r.membro);

  async function executar(alvos: Endereco[], base: ResultadoEmissao[]) {
    if (enviandoRef.current || !contrato || alvos.length === 0 || !cidOk || cidSemConfirmar) return;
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
    if (erro !== undefined) setAviso(mensagemErro(erro));
  }

  function emitir() {
    const conf = cadeia.validarEnderecos(texto, contrato); // revalida na hora do clique
    if (conf.erros.length > 0 || conf.validos.length === 0) return;
    void executar(conf.validos, []);
  }

  function confirmarInterrupcao() {
    const fechado = linhas.map((r): ResultadoEmissao => (r.status === 'pendente' || ehIncerto(r) ? { membro: r.membro, status: 'falhou', erro: 'envio interrompido: conferido no passo 5', txHash: r.txHash } : r));
    atualizar({ resultados: fechado });
    if (contrato) guardarEnvio(contrato, fechado);
  }

  if (!contrato) return <section><h2>Emitir certificados</h2><p>Antes, publique o contrato (passo anterior) ou informe o endereço de um contrato seu.</p></section>;

  return (
    <section>
      <h2>Emitir certificados</h2>
      {interrompido && (
        <div role="alert">
          <p><strong>Um envio foi interrompido: confira o estado no passo 5 antes de emitir de novo.</strong></p>
          <label>
            <input type="checkbox" onChange={(e) => e.target.checked && confirmarInterrupcao()} />
            {' '}Conferi no passo 5 (e no Etherscan) e quero emitir de novo
          </label>
        </div>
      )}
      <label htmlFor="enderecos">Endereços das carteiras dos membros (um por linha)</label>
      <textarea id="enderecos" rows={6} value={texto} onChange={(e) => setTexto(e.target.value)} disabled={enviando} style={{ width: '100%' }} />
      {v.erros.length > 0 && (
        <div role="alert">
          <p><strong>Corrija as linhas com erro para poder emitir. Nenhum certificado será emitido enquanto houver erro:</strong></p>
          <ul>{v.erros.map((e) => <li key={e.linha}>Linha {e.linha}: <code>{e.texto}</code>: {e.motivo}</li>)}</ul>
        </div>
      )}
      {v.validos.length > 0 && (
        <div>
          <p>
            <strong>{v.validos.length} {v.validos.length === 1 ? 'endereço válido' : 'endereços válidos'} de {v.validos.length + v.erros.length} {v.validos.length + v.erros.length === 1 ? 'linha' : 'linhas'}.</strong>
            {v.erros.length === 0 && <> Vai emitir {v.validos.length === 1 ? 'um certificado' : `${v.validos.length} certificados`}, um para cada carteira abaixo. Confira com calma:</>}
          </p>
          <ol>{v.validos.map((m) => <li key={m}><code>{m}</code></li>)}</ol>
        </div>
      )}
      <label htmlFor="cid">CID do JSON deste lote</label>
      <input id="cid" value={cidBruto} onChange={(e) => setCidBruto(e.target.value)} disabled={enviando} style={{ width: '100%' }} />
      {cid === '' && <p role="alert">Informe o CID do JSON.</p>}
      {cid !== '' && !cidOk && <p role="alert">Este CID não parece certo (formato inválido). Confira o que você colou.</p>}
      {cidOk && <p>Endereço gravado em cada certificado: <code>ipfs://{cid}</code>. Depois de emitido, não dá para trocar.</p>}
      {cidNaoConferido && (
        <div role="alert">
          <p><strong>Este CID não foi conferido nos gateways: se estiver errado, TODOS os certificados do lote saem com endereço quebrado e isso não tem conserto.</strong></p>
          <label>
            <input type="checkbox" checked={cidConfirmado === cid} onChange={(e) => setCidConfirmado(e.target.checked ? cid : '')} />
            {' '}Confirmo que abri esse CID e funciona
          </label>
        </div>
      )}
      <button type="button" onClick={emitir} disabled={!podeEmitir}>
        {enviando ? 'Emitindo…' : v.validos.length === 0 ? 'Emitir certificados' : `Emitir ${v.validos.length} ${v.validos.length === 1 ? 'certificado' : 'certificados'}`}
      </button>
      {aviso && <p role="alert">{aviso}</p>}
      {linhas.length > 0 && (
        <div aria-live="polite">
          <h3>Andamento</h3>
          <table>
            <thead><tr><th>Carteira</th><th>Situação</th><th>Transação</th></tr></thead>
            <tbody>
              {linhas.map((r) => (
                <tr key={r.membro}>
                  <td><code>{r.membro}</code></td>
                  <td>{ROTULO[r.status]}{r.erro ? `: ${r.erro}` : ''}</td>
                  <td>{r.txHash ? <a href={cadeia.linkExplorador(r.txHash, 'tx')} target="_blank" rel="noopener noreferrer">ver no Etherscan</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {falhados.length > 0 && (
            <button type="button" onClick={() => void executar(falhados, linhas)} disabled={!cidOk || cidSemConfirmar || bloqueado}>
              Tentar de novo só os que falharam ({falhados.length})
            </button>
          )}
        </div>
      )}
    </section>
  );
}
