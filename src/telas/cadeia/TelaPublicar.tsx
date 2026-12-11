import { useEffect, useRef, useState } from 'react';
import { formatEther } from 'viem';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import type { Custo } from '../../contracts/tipos';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { ErroEnvio } from './ErroEnvio';
import { descreverErro, type ErroTela } from './envio';
import type { PropsTela } from './props';
import { CHAVE_EQUIPE } from './rastros';
import './cadeia.css';

const ESPERAS_ESTIMAR_MS = [300, 1000, 3000];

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
  const [erro, setErro] = useState<ErroTela | null>(null);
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

  const [rodadaSaldo, setRodadaSaldo] = useState(0); // "Conferir meu saldo de novo": refaz a estimativa
  // Depois de recarregar, a tela abre antes de a Sessão devolver a conta à cadeia (src/sessao/carteira.ts reconfirma de forma assíncrona):
  // o 1º estimar falha com "Conecte a MetaMask". Refaz quando a conexão muda e tenta de novo algumas vezes, sem tocar em src/cadeia/.
  const conta = estado.conexao?.conta;
  const chainId = estado.conexao?.chainId;
  useEffect(() => {
    let vivo = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let n = 0;
    const estimar = () => cadeia.estimar('publicar').then(
      (c) => { if (vivo) { setCusto(c); setCustoFalhou(false); } },
      () => {
        if (!vivo) return;
        setCusto(null); setCustoFalhou(true); // o aviso aparece já; some se uma nova tentativa der certo
        if (n < ESPERAS_ESTIMAR_MS.length) timer = setTimeout(estimar, ESPERAS_ESTIMAR_MS[n++]);
      },
    );
    void estimar();
    return () => { vivo = false; clearTimeout(timer); };
  }, [rodadaSaldo, conta, chainId]);
  const semSaldo = !!custo && custo.faltaWei > 0n; // estimativa que falhou não trava (a MetaMask mostra o valor)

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
    let falha: unknown;
    let falhou = false;
    try {
      const r = await cadeia.publicar();
      atualizar({ contrato: r.contrato, resultados: [] }); // resultados antigos eram de outro contrato
      setOutro(false);
    } catch (e) {
      falha = e;
      falhou = true;
    } finally {
      enviandoRef.current = false;
      mudouPublicando(false);
      setEnviando(false);
    }
    // depois de destravar o botão: saldo curto consulta a cadeia (quanto falta) e não pode prender a tela
    if (falhou) setErro(await descreverErro(falha, true, () => cadeia.estimar('publicar')));
  }

  return (
    <section>
      <h2>Publicar o contrato</h2>
      <Campo rotulo="Nome da equipe ou identificador (aparece só no kit de entrega)" value={equipe} onChange={(e) => mudarEquipe(e.target.value)} />
      {custo && (
        <>
          <p>Custo estimado: <strong>{formatEther(custo.custoWei)} ETH</strong> ({REDE.nome}).</p>
          {custo.faltaWei > 0n && (
            <Aviso
              tipo="erro"
              proximoPasso={<>pegue no <a className="cadeia-link" href={REDE.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e volte.</>}
            >
              <strong>Faltam {formatEther(custo.faltaWei)} ETH na sua carteira.</strong>
              {' '}<Botao onClick={() => setRodadaSaldo((n) => n + 1)}>Conferir meu saldo de novo</Botao>
            </Aviso>
          )}
        </>
      )}
      {custoFalhou && <Aviso tipo="info">Não consegui estimar o custo agora. A MetaMask vai mostrar o valor antes de você confirmar.</Aviso>}
      {publicado ? (
        <div>
          <p>Contrato publicado em <code>{contrato}</code></p>
          <p><a className="cadeia-link" href={cadeia.linkExplorador(contrato, 'address')} target="_blank" rel="noopener noreferrer">Ver no Etherscan</a></p>
          <Botao onClick={() => setOutro(true)}>Publicar outro contrato</Botao>
        </div>
      ) : (
        <div>
          {outro && <Aviso tipo="erro">Isto cria um <strong>segundo</strong> contrato. O primeiro ({contrato}) continua existindo, mas o site passa a usar o novo.</Aviso>}
          {emCurso && !enviando && <Aviso tipo="info">Publicação em andamento: confirme ou recuse na MetaMask.</Aviso>}
          {/* 1 principal por tela: com contrato já publicado, o principal é o link "Continuar" do módulo */}
          <Botao variante={contrato ? 'secundario' : 'principal'} onClick={() => void publicar()} disabled={emCurso || semSaldo} aria-describedby={semSaldo ? 'motivo-saldo' : undefined}>
            {emCurso ? 'Publicando… confirme na MetaMask' : 'Publicar meu contrato'}
          </Botao>
          {semSaldo && <span id="motivo-saldo" className="cadeia-motivo">Sem SepoliaETH suficiente para a taxa: pegue no faucet (aviso acima) e confira o saldo de novo.</span>}
        </div>
      )}
      {erro && <ErroEnvio erro={erro} />}
    </section>
  );
}
