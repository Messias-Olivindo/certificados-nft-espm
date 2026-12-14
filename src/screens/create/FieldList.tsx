import { useState } from 'react';
import type { Field as FieldT, ColorText, Size } from '../../contracts/certificate';
import { LIMITS } from '../../certificate';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { newField, canAdd } from './defaults';

interface Props {
  fields: FieldT[];
  idTitle: string;
  selected: string | null;
  invalid: { campoId?: string; texto: string } | null; // campo a destacar (dado pessoal, regra, resposta do servidor)
  lightOnLight: ReadonlySet<string>;                    // campos de cor clara sobre o modelo claro
  onSelect: (id: string) => void;
  onChange: (fields: FieldT[]) => void;
}

export function FieldList({ fields, idTitle, selected, invalid, lightOnLight, onSelect, onChange }: Props) {
  const change = (id: string, partial: Partial<FieldT>) => onChange(fields.map((c) => (c.id === id ? { ...c, ...partial } : c)));
  const full = !canAdd(fields);
  // Fechada por padrão (1 linha). Abre ao pedir, ao selecionar e — sozinha — quando tem erro; depois de aberta, fica aberta.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const idError = invalid?.campoId;
  if (idError !== undefined && !opened.has(idError)) setOpened(new Set(opened).add(idError));
  return (
    <>
      <ul className="criar-campos">
        {fields.map((c) => {
          const title = c.id === idTitle;
          const checked = invalid?.campoId === c.id;
          const classes = ['criar-campo', c.id === selected && 'criar-campo-ativo', checked && 'criar-campo-erro', lightOnLight.has(c.id) && 'criar-campo-atencao'];
          if (!opened.has(c.id) && c.id !== selected) return (
            <li key={c.id} className={[...classes, 'criar-campo-resumo'].filter(Boolean).join(' ')}>
              <span><strong>{c.rotulo}:</strong> {c.valor || '(vazio)'}</span>
              <Button aria-label={`Editar: ${c.rotulo}`} onClick={() => { setOpened(new Set(opened).add(c.id)); onSelect(c.id); }}>Editar</Button>
            </li>
          );
          return (
            <li key={c.id} className={classes.filter(Boolean).join(' ')} role="group" aria-label={`Informação: ${c.rotulo}`} onFocusCapture={() => onSelect(c.id)}>
              {checked && <p className="criar-campo-motivo">{invalid?.texto}</p>}
              <Field label="Nome do campo" value={c.rotulo} maxLength={LIMITS.rotulo} aria-invalid={checked || undefined} onChange={(e) => change(c.id, { rotulo: e.target.value })} />
              <Field
                label="O que aparece no certificado"
                value={c.valor}
                maxLength={title ? LIMITS.nome : LIMITS.valor}
                help={title ? 'O título também é o nome do certificado.' : undefined}
                aria-invalid={checked || undefined}
                onChange={(e) => change(c.id, { valor: e.target.value })}
              />
              <div className="criar-campo-linha">
                <label>
                  Tamanho
                  <select value={c.tamanho} onChange={(e) => change(c.id, { tamanho: e.target.value as Size })}>
                    <option value="P">P (pequeno)</option>
                    <option value="M">M (médio)</option>
                    <option value="G">G (grande)</option>
                  </select>
                </label>
                <label>
                  Cor
                  <select value={c.cor} onChange={(e) => change(c.id, { cor: e.target.value as ColorText })}>
                    <option value="escura">Escura</option>
                    <option value="clara">Clara</option>
                  </select>
                </label>
              </div>
              <div className="criar-campo-linha">
                <Button aria-pressed={c.naImagem} aria-label={`Mostrar na imagem: ${c.rotulo}`} onClick={() => change(c.id, { naImagem: !c.naImagem })}>
                  <span aria-hidden="true">👁</span> {c.naImagem ? 'Na imagem' : 'Fora da imagem'}
                </Button>
                <Button
                  aria-label={`Apagar: ${c.rotulo}`}
                  disabled={title}
                  title={title ? 'O título é obrigatório' : undefined}
                  onClick={() => onChange(fields.filter((x) => x.id !== c.id))}
                >
                  <span aria-hidden="true">✕</span> Apagar
                </Button>
              </div>
              {title && <p className="criar-nota">O título é obrigatório: dá o nome ao certificado e não pode ser apagado.</p>}
            </li>
          );
        })}
        <li className="criar-fixo">Transferível: não <span className="criar-nota">(fixo: o certificado não pode ser passado para outra pessoa)</span></li>
      </ul>
      <Button aria-describedby={full ? 'criar-limite' : undefined} disabled={full} onClick={() => onChange([...fields, newField(fields)])}>
        + Adicionar informação
      </Button>
      {full && <p id="criar-limite" className="criar-nota">Você chegou ao limite de {LIMITS.camposMax} informações. Apague uma para adicionar outra.</p>}
    </>
  );
}
