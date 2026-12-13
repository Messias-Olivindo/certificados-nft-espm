import { useId, useRef, useState } from 'react';
import { BaseError } from 'viem';
import { cadeia } from '../cadeia';
import { REDE } from '../cadeia/rede';
import type { Custo, Endereco } from '../contracts/tipos';
import { mensagemErro } from '../metadado/erros';
import { abreviar, formatarEth } from '../metadado/formato';
import { AjudaTermo } from '../ui/AjudaTermo';
import { Aviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { gravar, gravarContrato, lerSessao } from './armazenamento';
import { limparCarteiraMudou, usarCarteiraMudou } from './carteira';
import { tituloDaArte } from './tituloDaArte';
import { usarSessao } from './usarSessao';

// Conectar a carteira dentro de qualquer módulo. Lê e grava a Sessao direto.
export function Conectar({ onContrato }: { onContrato?: (c: Endereco) => void }) {
  const [{ conexao }] = usarSessao();
  const carteiraMudou = usarCarteiraMudou();
  const titulo = useId();
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [arteDuvida, setArteDuvida] = useState<string | null>(null); // F7v1 P1-4: título da arte guardada que pode ser de outra equipe
  const [conectado, setConectado] = useState<Endereco | null>(null);
  const [custo, setCusto] = useState<Custo | null>(null);
  const [contratos, setContratos] = useState<Endereco[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const seq = useRef(0); // descarta resposta de uma conexão que já ficou velha (troca de conta no meio)

  async function conectar() {
    const minha = ++seq.current;
    setErro(null); setAviso(null); setArteDuvida(null); setConectado(null); setOcupado(true); setCusto(null); setContratos([]);
    try {
      const c = await cadeia.conectar();
      if (minha !== seq.current) return;
      if (c.chainId !== REDE.chainId) {
        setErro(`Sua carteira está em outra rede. Troque para a ${REDE.nome} e clique de novo.`);
        return;
      }
      gravar({ conexao: c });
      setConectado(c.conta);
      limparCarteiraMudou();
      // O contrato guardado no navegador pode ser de outra carteira: só o veredito `ok:false` descarta (erro de rede não é veredito).
      const guardado = lerSessao().contrato;
      if (guardado) {
        const v = await cadeia.checarContrato(guardado).catch(() => null);
        if (minha !== seq.current) return;
        if (v && !v.ok) {
          gravar({ contrato: undefined, resultados: [] });
          setAviso('O contrato guardado neste navegador não é desta carteira e foi descartado.');
          const sessao = lerSessao();
          if (sessao.arte) setArteDuvida(tituloDaArte(sessao)); // a arte e o título podem ser de outra equipe: pergunta, não apaga sozinho
        }
      }
      let estimativa: Custo;
      try {
        estimativa = await cadeia.estimar('publicar');
      } catch {
        if (minha === seq.current) setErro('Conectei, mas não consegui calcular o custo. Tente de novo.');
        return;
      }
      const achados = await cadeia.recuperarContratos(c.conta).catch(() => []);
      if (minha !== seq.current) return;
      setCusto(estimativa); setContratos(achados);
    } catch (e) {
      // shortcut: texto com letra acentuada = mensagem em português de cadeia.ts, mostrada como veio; BaseError do viem (RPC) leva URL e corpo do pedido, então cai no genérico mesmo acentuado. Troque por um código de erro se cadeia.ts passar a lançar mensagem sem acento.
      setErro(e instanceof Error && !(e instanceof BaseError) && /[ãõçáàâéêíóôú]/i.test(e.message) ? e.message : mensagemErro(e));
    } finally {
      if (minha === seq.current) setOcupado(false);
    }
  }

  function continuarCom(c: Endereco) {
    gravarContrato(c);
    onContrato?.(c);
  }

  return (
    <section aria-labelledby={titulo}>
      <h2 id={titulo}>Conectar a carteira</h2>
      <p>Use a MetaMask na rede {REDE.nome}. É uma rede de testes: o dinheiro não vale nada.</p>
      <AjudaTermo termo="metamask" /> <AjudaTermo termo="sepolia" />
      {carteiraMudou && <Aviso tipo="info">Sua carteira ou rede mudou. Conecte de novo.</Aviso>}
      <p>
        <Botao variante={conexao ? 'secundario' : 'principal'} onClick={conectar} disabled={ocupado}>
          {ocupado ? 'Conectando…' : conexao ? 'Conectar de novo' : 'Conectar MetaMask'}
        </Botao>
      </p>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {conectado && <Aviso tipo="ok">Conectado: conta {abreviar(conectado)} na rede {REDE.nome}.</Aviso>}
      {aviso && <Aviso tipo="info">{aviso}</Aviso>}
      {arteDuvida !== null && (
        <Aviso tipo="info">
          <p>A arte guardada ({arteDuvida}) pode ser de outra equipe. É da sua?</p>
          <Botao onClick={() => setArteDuvida(null)}>É nossa, manter</Botao>{' '}
          <Botao onClick={() => { gravar({ arte: undefined, campos: undefined }); setArteDuvida(null); }}>Não é, descartar a arte</Botao>
        </Aviso>
      )}
      {conexao && (
        <dl>
          <dt>Conta</dt><dd><code title={conexao.conta}>{abreviar(conexao.conta)}</code></dd>
          <dt>Rede</dt><dd>{REDE.nome}</dd>
          <dt>Saldo</dt><dd>{formatarEth(conexao.saldoWei)} SepoliaETH</dd>
        </dl>
      )}
      {conexao && custo && custo.faltaWei > 0n && (
        <Aviso tipo="info">
          Faltam {formatarEth(custo.faltaWei)} SepoliaETH para publicar o contrato.{' '}
          <a href={REDE.faucet} target="_blank" rel="noreferrer">Pegue SepoliaETH grátis no faucet</a>.
        </Aviso>
      )}
      {conexao && contratos.length > 0 && (
        <div>
          <p>Encontrei contratos seus de antes:</p>
          {contratos.map((c) => (
            <p key={c}><Botao onClick={() => continuarCom(c)}>Continuar com o contrato {c}</Botao></p>
          ))}
        </div>
      )}
    </section>
  );
}
