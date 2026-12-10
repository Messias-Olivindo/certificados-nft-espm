import { useState } from 'react';
import type { FormMetadado } from '../../contracts/tipos';
import { gerarMetadado } from '../../metadado/gerarMetadado';
import { validarCid, validarForm } from '../../metadado/validacao';
import { PainelCids } from './PainelCids';
import type { EstadoAssistente } from './estado';

const VAZIO: FormMetadado = { nome: '', descricao: '', emissor: '', data: '', identificador: '' };
const CAMPOS_UI: { k: keyof FormMetadado; rotulo: string; dica?: string; ph?: string }[] = [
  { k: 'nome', rotulo: 'Nome do certificado', ph: 'Certificado Trilha de Cripto' },
  { k: 'descricao', rotulo: 'Descrição', ph: 'Conclusão da trilha' },
  { k: 'emissor', rotulo: 'Emissor', dica: 'Quem emite o certificado (sua instituição ou grupo).' },
  { k: 'data', rotulo: 'Data (AAAA-MM-DD)', ph: '2026-12-07' },
  { k: 'identificador', rotulo: 'Identificador da equipe', ph: 'EQ-01' },
];

interface Props {
  estado: EstadoAssistente;
  atualizar: (p: Partial<EstadoAssistente>) => void;
  onLiberado: () => void;
}

export function TelaMetadado({ estado, atualizar, onLiberado }: Props) {
  const [cidArte, setCidArte] = useState(estado.cidArte ?? '');
  const form = estado.form ?? VAZIO;
  const { ok, erros } = validarForm(form);
  const erroCid = validarCid(cidArte.trim(), 'CID da arte');
  const pode = ok && !erroCid;

  function baixar() {
    const json = JSON.stringify(gerarMetadado(form, cidArte), null, 2) + '\n';
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'certificado.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0); // revogar já pode deixar o download vazio em alguns navegadores
  }

  return (
    <section aria-labelledby="h2">
      <h2 id="h2">2 · Dados do certificado</h2>
      <p>
        Primeiro suba a arte (PNG) no Pinata como arquivo público e copie o CID. Depois preencha os dados abaixo.
      </p>
      <p>
        <label htmlFor="cid-arte">CID da arte</label>
        <input id="cid-arte" value={cidArte} onChange={(e) => setCidArte(e.target.value)} />
        {erroCid && <span role="status"> {erroCid}</span>}
      </p>
      <p>
        Este certificado é da <strong>equipe</strong>. Não escreva nome de pessoa, RA nem e-mail em nenhum campo:
        o arquivo fica público e permanente.
      </p>
      {CAMPOS_UI.map(({ k, rotulo, dica, ph }) => (
        <p key={k}>
          <label htmlFor={`f-${k}`}>{rotulo}</label>
          <input
            id={`f-${k}`} value={form[k]} placeholder={ph} aria-describedby={dica ? `d-${k}` : undefined}
            onChange={(e) => atualizar({ form: { ...form, [k]: e.target.value } })}
          />
          {dica && <small id={`d-${k}`}> {dica}</small>}
        </p>
      ))}
      {!ok && <ul role="status">{Object.values(erros).map((m) => <li key={m}>{m}</li>)}</ul>}
      <p><button type="button" onClick={baixar} disabled={!pode}>Baixar certificado.json</button></p>
      <p>Agora suba o <code>certificado.json</code> no Pinata e copie o segundo CID.</p>
      <PainelCids
        cidArte={cidArte} setCidArte={setCidArte} mostrarCampoArte={false}
        rotuloContinuar="Continuar: publicar o contrato"
        onLiberado={(a, j) => { atualizar({ cidArte: a, cidJson: j }); onLiberado(); }}
      />
    </section>
  );
}
