import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Field as FieldT, Background, IpfsRequest } from '../../contracts/certificate';
import { LIMITS, findDataPersonal, validateRequest } from '../../certificate';
import { save } from '../../session/storage';
import { useSession } from '../../session/useSession';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Card } from '../../ui/Card';
import { Module } from '../../ui/Module';
import { MODULES } from '../home/modules';
import './Create.css';
import { submitRequest, messageOfError, type Result as ResponseSubmission } from './submit';
import { FieldList } from './FieldList';
import { DESCRIPTION_DEFAULT, fieldsDefault, idOfTitle } from './defaults';
import { buildPreview } from './buildPreview';
import { Preview } from './Preview';
import { redraw } from './redraw';
import { SavedCodes, Result } from './Result';

const ERROR_FORMAT = 'Esse formato não funciona. Exporte a imagem como JPG ou PNG e escolha de novo.';
const ERROR_HEAVY = 'A imagem é pesada demais. Escolha uma menor.';

export function Create() {
  const { title, does, needs } = MODULES.criar;
  const [session] = useSession();
  const [fields, setFields] = useState<FieldT[]>(() => (session.campos?.length ? session.campos : fieldsDefault()));
  const [description, setDescription] = useState(DESCRIPTION_DEFAULT);
  const [code, setCode] = useState(''); // só em memória: nunca vai para a Sessão nem para o localStorage
  const [mode, setMode] = useState<'modelo' | 'arte'>('modelo');
  const [artwork, setArtwork] = useState<string | null>(null); // base64 do JPEG já redesenhado
  const [versionArtwork, setVersionArtwork] = useState(0);
  const [checkbox, setCheckbox] = useState(false);
  const [errorArtwork, setErrorArtwork] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [response, setResponse] = useState<{ chave: string; r: ResponseSubmission } | null>(null);
  const sendingRef = useRef(false); // trava síncrona: dois cliques no mesmo instante = 1 POST
  const readingRef = useRef(0);      // só a última escolha de arquivo vale

  const idTitle = idOfTitle(fields);
  const titleField = fields.find((c) => c.id === idTitle);
  const name = titleField?.valor ?? '';
  const background: Background = useMemo(() => (mode === 'arte' && artwork ? { tipo: 'arte', base64: artwork } : { tipo: 'modelo' }), [mode, artwork]);
  const preview = useMemo(() => buildPreview(background, fields), [background, fields]);
  const request: IpfsRequest = { codigoTurma: code.trim(), nome: name, descricao: description, fundo: background, campos: fields }; // trim: 'abc ' dá 401
  const personal = findDataPersonal(fields, name, description);
  const personalInDescription = personal !== null && personal.campoId === undefined; // os campos (e o Título) vêm antes; sem campo, o achado está na descrição
  const rule = validateRequest(request);
  const lightOnLight = new Set(background.tipo === 'modelo' ? fields.filter((c) => c.naImagem && c.cor === 'clara').map((c) => c.id) : []);

  // O resultado só vale para o estado em que foi pedido: mudou algo, some da tela.
  const key = JSON.stringify([mode, versionArtwork, fields, description, code.trim()]);
  const current = response?.chave === key ? response.r : null;
  const sent = current?.ok === true;

  // UM motivo por vez, o mais importante primeiro.
  const block: { campoId?: string; texto: string; alvo?: 'invalido' | 'arquivo' | 'caixa' | 'codigo' } | null =
    personal ? { campoId: personal.campoId, texto: personal.motivo, alvo: 'invalido' }
    : !rule.ok ? { campoId: rule.campoId ?? (name.trim() === '' ? idTitle : undefined), texto: rule.detalhe, ...(rule.campoId !== undefined || name.trim() === '' ? { alvo: 'invalido' as const } : {}) }
    : 'erro' in preview ? { texto: `${preview.erro} Escolha a imagem de novo.`, alvo: 'arquivo' }
    : preparing ? { texto: 'Preparando a imagem…' }
    : mode === 'arte' && !artwork ? { texto: 'Escolha o arquivo da sua arte.', alvo: 'arquivo' }
    : mode === 'arte' && !checkbox ? { texto: 'Marque a caixa: a arte não pode ter nome, RA nem foto de pessoa.', alvo: 'caixa' }
    : !code.trim() ? { texto: 'Digite o código da turma.', alvo: 'codigo' }
    : sending ? { texto: 'Enviando… aguarde.' }
    : sent ? { texto: 'Já enviado. Mude algo para enviar de novo.' }
    : null;
  const failure = current && !current.ok ? current : null;
  const highlight = block?.campoId !== undefined ? block : failure?.campoId !== undefined ? { campoId: failure.campoId, texto: messageOfError(failure).texto } : null;

  // "Ir ao campo": foco e rolagem até o que impede o envio (campo com erro, arquivo, caixa da arte, código).
  function goToField() {
    if (!block?.alvo) return;
    const target = document.querySelector<HTMLElement>(block.alvo === 'invalido' ? '[aria-invalid="true"]' : `[data-alvo="${block.alvo}"]`);
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
  }

  function chooseMode(newValue: 'modelo' | 'arte') {
    if (newValue === mode) return;
    readingRef.current++;
    setMode(newValue);
    setCheckbox(false); // a confirmação valia para a imagem anterior
    setArtwork(null);
    setErrorArtwork(null);
    setPreparing(false);
    setVersionArtwork((v) => v + 1);
  }

  async function onChooseFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;
    const my = ++readingRef.current;
    setCheckbox(false); // trocar a arte desmarca a caixa (decisão CTO T09-07)
    setErrorArtwork(null);
    setPreparing(true);
    const r = await redraw(file);
    if (my !== readingRef.current) return;
    setPreparing(false);
    setCheckbox(false); // a arte que terminou de carregar é outra: o aluno ainda não a confirmou
    if (r.ok) {
      setArtwork(r.base64);
      setVersionArtwork((v) => v + 1);
    } else {
      // arquivo novo recusado: a arte antiga não pode ficar viva (a prévia mostraria uma e o envio levaria outra)
      setArtwork(null);
      setVersionArtwork((v) => v + 1);
      setErrorArtwork(r.erro === 'pesada' ? ERROR_HEAVY : ERROR_FORMAT);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submit();
  }

  async function submit() {
    if (sendingRef.current || block) return;
    const v = validateRequest(request);
    if (!v.ok) {
      setResponse({ chave: key, r: { ok: false, erro: 'campos-invalidos', detalhe: v.detalhe, ...(v.campoId ? { campoId: v.campoId } : {}) } });
      return;
    }
    sendingRef.current = true;
    setSending(true);
    const r = await submitRequest(v.pedido);
    sendingRef.current = false;
    setSending(false);
    setResponse({ chave: key, r });
    if (r.ok) save({ arte: { cidArte: r.cidArte, cidJson: r.cidJson, origem: 'gerada', conferida: false }, campos: v.pedido.campos });
  }

  const msg = failure ? messageOfError(failure) : null;

  return (
    <Module title={title} does={does} needs={needs}>
      <fieldset className="criar-sem-borda" disabled={sending}>
      <div className="criar-grade">
        <div className="criar-esq">
          <Card titulo="Fundo do certificado">
            <fieldset className="criar-opcoes">
              <legend>De onde vem o fundo?</legend>
              <label className="criar-opcao">
                <input type="radio" name="fundo" checked={mode === 'modelo'} onChange={() => chooseMode('modelo')} />
                Usar o modelo pronto do site
              </label>
              <label className="criar-opcao">
                <input type="radio" name="fundo" checked={mode === 'arte'} onChange={() => chooseMode('arte')} />
                Usar minha arte (PNG ou JPG)
              </label>
            </fieldset>
            {mode === 'arte' && (
              <>
                <Field
                  label="Escolha a imagem"
                  type="file"
                  accept="image/png,image/jpeg"
                  help="A imagem é ajustada ao tamanho do certificado; as bordas podem ser cortadas. Ela é refeita aqui no navegador: localização e dados da foto não sobem."
                  data-alvo="arquivo"
                  onChange={(e) => void onChooseFile(e)}
                />
                {errorArtwork && <Notice type="erro">{errorArtwork}</Notice>}
                <label className="criar-opcao">
                  <input type="checkbox" data-alvo="caixa" checked={checkbox} disabled={preparing} onChange={(e) => setCheckbox(e.target.checked)} />
                  Minha arte não tem nome, RA nem foto de pessoa
                </label>
              </>
            )}
          </Card>
          <Preview preview={preview} fields={fields} selected={selected} locked={sending} onSelect={setSelected}
            onMover={(id, x, y) => setFields((cs) => cs.map((c) => (c.id === id ? { ...c, x, y } : c)))} />
          {[...lightOnLight].map((id) => (
            <Notice key={id} type="info">
              O texto “{fields.find((c) => c.id === id)?.rotulo}” está em cor clara e some no fundo claro do modelo. Troque para a cor escura ou use uma arte escura.
            </Notice>
          ))}
        </div>

        <div className="criar-dir">
          <Card titulo="Informações do certificado">
            {personal && <Notice type="erro">{personal.motivo}</Notice>}
            <FieldList fields={fields} idTitle={idTitle} selected={selected} invalid={highlight}
              lightOnLight={lightOnLight} onSelect={setSelected} onChange={setFields} />
            <div className="ui-campo">
              <label htmlFor="criar-descricao">Descrição</label>
              <textarea
                id="criar-descricao"
                rows={5}
                maxLength={LIMITS.descricao}
                value={description}
                aria-invalid={personalInDescription || undefined}
                aria-describedby={personalInDescription ? 'criar-descricao-erro' : undefined}
                onChange={(e) => setDescription(e.target.value)}
              />
              {personalInDescription && <p id="criar-descricao-erro" className="ui-campo-erro">{personal.motivo}</p>}
            </div>
          </Card>
        </div>
      </div>
      </fieldset>

      <Card titulo="Gerar e enviar">
        <form onSubmit={onSubmit}>
          <fieldset className="criar-sem-borda" disabled={sending}>
            <Field label="Código da turma" autoComplete="off" data-alvo="codigo" value={code} help="Peça à equipe. O código não fica salvo no navegador." onChange={(e) => setCode(e.target.value)} />
          </fieldset>
          <Button type="submit" variant="principal" disabled={block !== null} aria-describedby={block ? 'criar-motivo' : undefined}>
            Gerar e enviar ao IPFS
          </Button>
        </form>
        {block && (
          <div className="criar-barra">
            <p id="criar-motivo" className="criar-motivo">{block.texto}</p>
            {block.alvo && <Button onClick={goToField}>Ir ao campo</Button>}
          </div>
        )}
        {msg && <Notice type="erro" nextStep={msg.passo}>{msg.texto}</Notice>}
        {current?.ok ? <Result cidArte={current.cidArte} cidJson={current.cidJson} />
          : session.arte && <SavedCodes cidArte={session.arte.cidArte} cidJson={session.arte.cidJson} />}
      </Card>
    </Module>
  );
}
