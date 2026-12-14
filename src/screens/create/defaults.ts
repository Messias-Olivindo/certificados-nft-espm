// Valores iniciais e regras pequenas dos campos do certificado.
import type { Field } from '../../contracts/certificate';
import { LIMITS } from '../../certificate';

export const DESCRIPTION_DEFAULT = 'Certificado de participação emitido pela ESPM. Este certificado não pode ser transferido.';

// "dezembro de 2026". shortcut: depende do ICU do navegador; se vier em inglês, o aluno edita o campo.
export function monthAndYearInFull(today = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(today);
}

export function fieldsDefault(today = new Date()): Field[] {
  const base = { naImagem: true, x: 50, cor: 'escura' } as const;
  return [
    { ...base, id: 'titulo', rotulo: 'Título', valor: 'Certificado de participação', y: 28, tamanho: 'G' },
    { ...base, id: 'emissor', rotulo: 'Emissor', valor: 'ESPM', y: 42, tamanho: 'M' },
    { ...base, id: 'data', rotulo: 'Data', valor: monthAndYearInFull(today), y: 56, tamanho: 'P' },
    { ...base, id: 'equipe', rotulo: 'Equipe', valor: '', y: 70, tamanho: 'M' },
  ];
}

// y do campo novo: entre 10 e 90, de 5 em 5, o que MAIS se afasta do campo mais próximo (empate: o mais baixo na imagem, y maior).
// Assim campos novos não nascem empilhados no mesmo ponto.
function yLivre(existing: Field[]): number {
  let best = 90;
  let slack = -1;
  for (let y = 90; y >= 10; y -= 5) {
    const d = Math.min(...existing.map((c) => Math.abs(c.y - y)), Infinity);
    if (d > slack) { slack = d; best = y; }
  }
  return best;
}

// id estável a-z0-9-: o primeiro "campo-N" que ainda não existe (não repete id depois de apagar).
export function newField(existing: Field[]): Field {
  const used = new Set(existing.map((c) => c.id));
  let n = 1;
  while (used.has(`campo-${n}`)) n++;
  return { id: `campo-${n}`, rotulo: `Informação ${n}`, valor: '', naImagem: true, x: 50, y: yLivre(existing), tamanho: 'M', cor: 'escura' };
}

// O Título (id "titulo") dá o nome do pedido. Se a Sessão trouxer campos sem ele, vale o primeiro.
export const idOfTitle = (fields: Field[]): string => fields.find((c) => c.id === 'titulo')?.id ?? fields[0]?.id ?? 'titulo';

export const canAdd = (fields: Field[]) => fields.length < LIMITS.camposMax;
