import type { Kit } from '../contracts/tipos';

const ipfs = (cid: string) => (cid ? `ipfs://${cid}` : 'não informado');

// Texto puro do kit de entrega (desenho §2.5). Sem dado pessoal: a equipe aparece só como título.
export function formatarKit(kit: Kit): string {
  return [
    `KIT DE ENTREGA${kit.equipe ? ` · ${kit.equipe}` : ''}`,
    '',
    '1. Contrato',
    `Endereço: ${kit.contrato}`,
    `Etherscan: ${kit.linkExplorador}`,
    `Dono (quem publicou): ${kit.dono}`,
    '',
    '2. Arte e metadado (IPFS)',
    `Arte: ${ipfs(kit.cidArte)}`,
    `JSON: ${ipfs(kit.cidJson)}`,
    '',
    '3. Certificados emitidos',
    ...kit.tokens.map((t) => `Token ${t.id} · dono ${t.dono} · locked: ${t.locked ? 'sim' : 'não'}`),
    `Trava (simulação de transferência a partir do dono): ${kit.trava}`,
    'Páginas públicas:',
    ...kit.paginasPublicas.map((u) => `- ${u}`),
    '',
    '4. Decisões: escrever à parte',
    'A equipe escreve por que escolheu este padrão, esta trava e este metadado. O site não escreve por vocês.',
    '',
  ].join('\n');
}
