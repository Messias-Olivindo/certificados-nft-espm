// Valores iniciais e regras pequenas dos campos do certificado.
import type { Campo } from '../../contracts/certificado';
import { LIMITES } from '../../certificado';

export const DESCRICAO_PADRAO = 'Certificado de participação emitido pela ESPM. Este certificado não pode ser transferido.';

// "dezembro de 2026". shortcut: depende do ICU do navegador; se vier em inglês, o aluno edita o campo.
export function mesEAnoPorExtenso(hoje = new Date()): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(hoje);
}

export function camposPadrao(hoje = new Date()): Campo[] {
  const base = { naImagem: true, x: 50, cor: 'escura' } as const;
  return [
    { ...base, id: 'titulo', rotulo: 'Título', valor: 'Certificado de participação', y: 28, tamanho: 'G' },
    { ...base, id: 'emissor', rotulo: 'Emissor', valor: 'ESPM', y: 42, tamanho: 'M' },
    { ...base, id: 'data', rotulo: 'Data', valor: mesEAnoPorExtenso(hoje), y: 56, tamanho: 'P' },
    { ...base, id: 'equipe', rotulo: 'Equipe', valor: '', y: 70, tamanho: 'M' },
  ];
}

// y do campo novo: entre 10 e 90, de 5 em 5, o que MAIS se afasta do campo mais próximo (empate: o mais baixo na imagem, y maior).
// Assim campos novos não nascem empilhados no mesmo ponto.
function yLivre(existentes: Campo[]): number {
  let melhor = 90;
  let folga = -1;
  for (let y = 90; y >= 10; y -= 5) {
    const d = Math.min(...existentes.map((c) => Math.abs(c.y - y)), Infinity);
    if (d > folga) { folga = d; melhor = y; }
  }
  return melhor;
}

// id estável a-z0-9-: o primeiro "campo-N" que ainda não existe (não repete id depois de apagar).
export function novoCampo(existentes: Campo[]): Campo {
  const usados = new Set(existentes.map((c) => c.id));
  let n = 1;
  while (usados.has(`campo-${n}`)) n++;
  return { id: `campo-${n}`, rotulo: `Informação ${n}`, valor: '', naImagem: true, x: 50, y: yLivre(existentes), tamanho: 'M', cor: 'escura' };
}

// O Título (id "titulo") dá o nome do pedido. Se a Sessão trouxer campos sem ele, vale o primeiro.
export const idDoTitulo = (campos: Campo[]): string => campos.find((c) => c.id === 'titulo')?.id ?? campos[0]?.id ?? 'titulo';

export const podeAdicionar = (campos: Campo[]) => campos.length < LIMITES.camposMax;
