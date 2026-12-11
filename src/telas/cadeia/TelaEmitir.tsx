import { useMemo, useRef, useState } from 'react';
import { cadeia } from '../../cadeia';
import type { Endereco, ResultadoEmissao, StatusEmissao } from '../../contracts/tipos';
import { AjudaTermo } from '../../ui/AjudaTermo';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { CID_VALIDO, limparCid } from './cid';
import { ErroEnvio } from './ErroEnvio';
import { aplicarFalhas, descreverErro, ehIncerto, guardarEnvio, lerEnvio, mesclar, type ErroTela } from './envio';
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

export function TelaEmitir({ estado, atualizar, travaConferencia }: PropsTela) {
  const contrato = estado.contrato;
  const [texto, setTexto] = useState('');
  const [cidBruto, setCidBruto] = useState(estado.cidJson ?? '');
  // O código do certificado da Sessão mudou (ex.: o aluno colou os códigos que já tinha): o campo acompanha.
  const [cidDaSessao, setCidDaSessao] = useState(estado.cidJson);
  if (estado.cidJson !== cidDaSessao) { setCidDaSessao(estado.cidJson); setCidBruto(estado.cidJson ?? ''); }
  // Linhas vêm do estado do assistente (o envio segue rodando se esta tela desmontar); o localStorage só cobre o recarregar da aba.
  const [recuperados] = useState(() => lerEnvio(contrato));
  const linhas = estado.resultados.length ? estado.resultados : recuperados;
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<ErroTela | null>(null);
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
  const podeEmitir = !!contrato && v.erros.length === 0 && v.validos.length > 0 && cidOk && !cidSemConfirmar && !bloqueado && !travaConferencia;
  const falhados = linhas.filter((r) => r.status === 'falhou' && !ehIncerto(r)).map((r) => r.membro);

  async function executar(alvos: Endereco[], base: ResultadoEmissao[]) {
    if (enviandoRef.current || !contrato || alvos.length === 0 || !cidOk || cidSemConfirmar || travaConferencia) return;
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
    if (erro !== undefined) setAviso(await descreverErro(erro, false, () => cadeia.estimar({ emitir: alvos.length })));
  }

  function emitir() {
    const conf = cadeia.validarEnderecos(texto, contrato); // revalida na hora do clique
    if (conf.erros.length > 0 || conf.validos.length === 0) return;
    void executar(conf.validos, []);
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
      <Campo rotulo="CID do JSON deste lote" value={cidBruto} onChange={(e) => setCidBruto(e.target.value)} disabled={enviando} />
      <AjudaTermo termo="cid" />
      {cid === '' && <Aviso tipo="erro">Informe o CID do JSON.</Aviso>}
      {cid !== '' && !cidOk && <Aviso tipo="erro">Este CID não parece certo (formato inválido). Confira o que você colou.</Aviso>}
      {cidOk && <p>Endereço gravado em cada certificado: <code>ipfs://{cid}</code>. Depois de emitido, não dá para trocar.</p>}
      {cidNaoConferido && (
        <Aviso tipo="erro">
          <p><strong>Este CID não foi conferido nos gateways: se estiver errado, TODOS os certificados do lote saem com endereço quebrado e isso não tem conserto.</strong></p>
          <label>
            <input type="checkbox" checked={cidConfirmado === cid} onChange={(e) => setCidConfirmado(e.target.checked ? cid : '')} />
            {' '}Confirmo que abri esse CID e funciona
          </label>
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
                  <td>{ROTULO[r.status]}{r.erro ? `: ${r.erro}` : ''}</td>
                  <td>{r.txHash ? <a className="cadeia-link" href={cadeia.linkExplorador(r.txHash, 'tx')} target="_blank" rel="noopener noreferrer">ver no Etherscan</a> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {falhados.length > 0 && (
            <Botao onClick={() => void executar(falhados, linhas)} disabled={!cidOk || cidSemConfirmar || bloqueado || !!travaConferencia}>
              Tentar de novo só os que falharam ({falhados.length})
            </Botao>
          )}
        </div>
      )}
    </section>
  );
}
