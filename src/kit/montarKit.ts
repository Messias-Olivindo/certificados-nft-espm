import type { Endereco, Kit, TokenInfo } from '../contracts/tipos';

// Resumo da trava: só "recusado" se TODOS os tokens recusaram; um que não recusou derruba o resumo.
export function resumoTrava(tokens: TokenInfo[]): string {
  if (tokens.length === 0 || tokens.some((t) => !t.trava.reverteu)) return 'NÃO recusou';
  return `recusado (${[...new Set(tokens.map((t) => t.trava.erro ?? 'sem nome de erro'))].join(', ')})`;
}

export function montarKit(a: {
  equipe: string; contrato: Endereco; dono: Endereco; linkExplorador: string;
  cidArte?: string; cidJson?: string; tokens: TokenInfo[]; origem: string;
}): Kit {
  return {
    equipe: a.equipe, contrato: a.contrato, dono: a.dono, linkExplorador: a.linkExplorador,
    cidArte: a.cidArte ?? '', cidJson: a.cidJson ?? '',
    tokens: a.tokens.map((t) => ({ id: t.id, dono: t.dono, locked: t.locked })),
    trava: resumoTrava(a.tokens),
    paginasPublicas: a.tokens.map((t) => `${a.origem}/c/${a.contrato}/${t.id}`),
  };
}
