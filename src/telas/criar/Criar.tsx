import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Campo as CampoT, Fundo, PedidoIpfs } from '../../contracts/certificado';
import { LIMITES, procurarDadoPessoal, validarPedido } from '../../certificado';
import { gravar } from '../../sessao/armazenamento';
import { usarSessao } from '../../sessao/usarSessao';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Card } from '../../ui/Card';
import { Modulo } from '../../ui/Modulo';
import { MODULOS } from '../inicio/modulos';
import './Criar.css';
import { enviarPedido, mensagemDoErro, type Resultado as RespostaEnvio } from './enviar';
import { ListaCampos } from './ListaCampos';
import { DESCRICAO_PADRAO, camposPadrao, idDoTitulo } from './padrao';
import { montarPrevia } from './montarPrevia';
import { Previa } from './Previa';
import { redesenhar } from './redesenhar';
import { CodigosGuardados, Resultado } from './Resultado';

const ERRO_FORMATO = 'Esse formato não funciona. Exporte a imagem como JPG ou PNG e escolha de novo.';
const ERRO_PESADA = 'A imagem é pesada demais. Escolha uma menor.';

export function Criar() {
  const { titulo, faz, precisa } = MODULOS.criar;
  const [sessao] = usarSessao();
  const [campos, setCampos] = useState<CampoT[]>(() => (sessao.campos?.length ? sessao.campos : camposPadrao()));
  const [descricao, setDescricao] = useState(DESCRICAO_PADRAO);
  const [codigo, setCodigo] = useState(''); // só em memória: nunca vai para a Sessão nem para o localStorage
  const [modo, setModo] = useState<'modelo' | 'arte'>('modelo');
  const [arte, setArte] = useState<string | null>(null); // base64 do JPEG já redesenhado
  const [versaoArte, setVersaoArte] = useState(0);
  const [caixa, setCaixa] = useState(false);
  const [erroArte, setErroArte] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resposta, setResposta] = useState<{ chave: string; r: RespostaEnvio } | null>(null);
  const enviandoRef = useRef(false); // trava síncrona: dois cliques no mesmo instante = 1 POST
  const leituraRef = useRef(0);      // só a última escolha de arquivo vale

  const idTitulo = idDoTitulo(campos);
  const tituloCampo = campos.find((c) => c.id === idTitulo);
  const nome = tituloCampo?.valor ?? '';
  const fundo: Fundo = useMemo(() => (modo === 'arte' && arte ? { tipo: 'arte', base64: arte } : { tipo: 'modelo' }), [modo, arte]);
  const previa = useMemo(() => montarPrevia(fundo, campos), [fundo, campos]);
  const pedido: PedidoIpfs = { codigoTurma: codigo.trim(), nome, descricao, fundo, campos }; // trim: 'abc ' dá 401
  const pessoal = procurarDadoPessoal(campos, nome, descricao);
  const pessoalNaDescricao = pessoal !== null && pessoal.campoId === undefined; // os campos (e o Título) vêm antes; sem campo, o achado está na descrição
  const regra = validarPedido(pedido);
  const claroNoClaro = new Set(fundo.tipo === 'modelo' ? campos.filter((c) => c.naImagem && c.cor === 'clara').map((c) => c.id) : []);

  // O resultado só vale para o estado em que foi pedido: mudou algo, some da tela.
  const chave = JSON.stringify([modo, versaoArte, campos, descricao, codigo.trim()]);
  const atual = resposta?.chave === chave ? resposta.r : null;
  const enviado = atual?.ok === true;

  // UM motivo por vez, o mais importante primeiro.
  const bloqueio: { campoId?: string; texto: string } | null =
    pessoal ? { campoId: pessoal.campoId, texto: pessoal.motivo }
    : !regra.ok ? { campoId: regra.campoId ?? (nome.trim() === '' ? idTitulo : undefined), texto: regra.detalhe }
    : 'erro' in previa ? { texto: `${previa.erro} Escolha a imagem de novo.` }
    : preparando ? { texto: 'Preparando a imagem…' }
    : modo === 'arte' && !arte ? { texto: 'Escolha o arquivo da sua arte.' }
    : modo === 'arte' && !caixa ? { texto: 'Marque a caixa: a arte não pode ter nome, RA nem foto de pessoa.' }
    : !codigo.trim() ? { texto: 'Digite o código da turma.' }
    : enviando ? { texto: 'Enviando… aguarde.' }
    : enviado ? { texto: 'Já enviado. Mude algo para enviar de novo.' }
    : null;
  const falha = atual && !atual.ok ? atual : null;
  const destaque = bloqueio?.campoId !== undefined ? bloqueio : falha?.campoId !== undefined ? { campoId: falha.campoId, texto: mensagemDoErro(falha).texto } : null;

  function escolherModo(novo: 'modelo' | 'arte') {
    if (novo === modo) return;
    leituraRef.current++;
    setModo(novo);
    setCaixa(false); // a confirmação valia para a imagem anterior
    setArte(null);
    setErroArte(null);
    setPreparando(false);
    setVersaoArte((v) => v + 1);
  }

  async function aoEscolherArquivo(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    const minha = ++leituraRef.current;
    setCaixa(false); // trocar a arte desmarca a caixa (decisão CTO T09-07)
    setErroArte(null);
    setPreparando(true);
    const r = await redesenhar(arquivo);
    if (minha !== leituraRef.current) return;
    setPreparando(false);
    setCaixa(false); // a arte que terminou de carregar é outra: o aluno ainda não a confirmou
    if (r.ok) {
      setArte(r.base64);
      setVersaoArte((v) => v + 1);
    } else {
      // arquivo novo recusado: a arte antiga não pode ficar viva (a prévia mostraria uma e o envio levaria outra)
      setArte(null);
      setVersaoArte((v) => v + 1);
      setErroArte(r.erro === 'pesada' ? ERRO_PESADA : ERRO_FORMATO);
    }
  }

  function aoEnviar(e: FormEvent) {
    e.preventDefault();
    void enviar();
  }

  async function enviar() {
    if (enviandoRef.current || bloqueio) return;
    const v = validarPedido(pedido);
    if (!v.ok) {
      setResposta({ chave, r: { ok: false, erro: 'campos-invalidos', detalhe: v.detalhe, ...(v.campoId ? { campoId: v.campoId } : {}) } });
      return;
    }
    enviandoRef.current = true;
    setEnviando(true);
    const r = await enviarPedido(v.pedido);
    enviandoRef.current = false;
    setEnviando(false);
    setResposta({ chave, r });
    if (r.ok) gravar({ arte: { cidArte: r.cidArte, cidJson: r.cidJson, origem: 'gerada', conferida: false }, campos: v.pedido.campos });
  }

  const msg = falha ? mensagemDoErro(falha) : null;

  return (
    <Modulo titulo={titulo} faz={faz} precisa={precisa}>
      <fieldset className="criar-sem-borda" disabled={enviando}>
      <div className="criar-grade">
        <div className="criar-esq">
          <Card titulo="1. Fundo do certificado">
            <fieldset className="criar-opcoes">
              <legend>De onde vem o fundo?</legend>
              <label className="criar-opcao">
                <input type="radio" name="fundo" checked={modo === 'modelo'} onChange={() => escolherModo('modelo')} />
                Usar o modelo pronto do site
              </label>
              <label className="criar-opcao">
                <input type="radio" name="fundo" checked={modo === 'arte'} onChange={() => escolherModo('arte')} />
                Usar minha arte (PNG ou JPG)
              </label>
            </fieldset>
            {modo === 'arte' && (
              <>
                <Campo
                  rotulo="Escolha a imagem"
                  type="file"
                  accept="image/png,image/jpeg"
                  ajuda="A imagem é ajustada ao tamanho do certificado; as bordas podem ser cortadas. Ela é refeita aqui no navegador: localização e dados da foto não sobem."
                  onChange={(e) => void aoEscolherArquivo(e)}
                />
                {erroArte && <Aviso tipo="erro">{erroArte}</Aviso>}
                <label className="criar-opcao">
                  <input type="checkbox" checked={caixa} disabled={preparando} onChange={(e) => setCaixa(e.target.checked)} />
                  Minha arte não tem nome, RA nem foto de pessoa
                </label>
              </>
            )}
          </Card>
          <Previa previa={previa} campos={campos} selecionado={selecionado} travado={enviando} onSelecionar={setSelecionado}
            onMover={(id, x, y) => setCampos((cs) => cs.map((c) => (c.id === id ? { ...c, x, y } : c)))} />
          {[...claroNoClaro].map((id) => (
            <Aviso key={id} tipo="info">
              O texto “{campos.find((c) => c.id === id)?.rotulo}” está em cor clara e some no fundo claro do modelo. Troque para a cor escura ou use uma arte escura.
            </Aviso>
          ))}
        </div>

        <div className="criar-dir">
          <Card titulo="2. Informações do certificado">
            {pessoal && <Aviso tipo="erro">{pessoal.motivo}</Aviso>}
            <ListaCampos campos={campos} idTitulo={idTitulo} selecionado={selecionado} invalido={destaque}
              claroNoClaro={claroNoClaro} onSelecionar={setSelecionado} onMudar={setCampos} />
            <div className="ui-campo">
              <label htmlFor="criar-descricao">Descrição</label>
              <textarea
                id="criar-descricao"
                rows={3}
                maxLength={LIMITES.descricao}
                value={descricao}
                aria-invalid={pessoalNaDescricao || undefined}
                aria-describedby={pessoalNaDescricao ? 'criar-descricao-erro' : undefined}
                onChange={(e) => setDescricao(e.target.value)}
              />
              {pessoalNaDescricao && <p id="criar-descricao-erro" className="ui-campo-erro">{pessoal.motivo}</p>}
            </div>
          </Card>
        </div>
      </div>
      </fieldset>

      <Card titulo="3. Gerar e enviar">
        <form onSubmit={aoEnviar}>
          <fieldset className="criar-sem-borda" disabled={enviando}>
            <Campo rotulo="Código da turma" autoComplete="off" value={codigo} ajuda="Peça à equipe. O código não fica salvo no navegador." onChange={(e) => setCodigo(e.target.value)} />
          </fieldset>
          <Botao type="submit" variante="principal" disabled={bloqueio !== null} aria-describedby={bloqueio ? 'criar-motivo' : undefined}>
            Gerar e enviar ao IPFS
          </Botao>
        </form>
        {bloqueio && <p id="criar-motivo" className="criar-motivo">{bloqueio.texto}</p>}
        {msg && <Aviso tipo="erro" proximoPasso={msg.passo}>{msg.texto}</Aviso>}
        {atual?.ok ? <Resultado cidArte={atual.cidArte} cidJson={atual.cidJson} />
          : sessao.arte && <CodigosGuardados cidArte={sessao.arte.cidArte} cidJson={sessao.arte.cidJson} />}
      </Card>
    </Modulo>
  );
}
