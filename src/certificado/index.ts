// Funções puras de contracts/certificado.ts (mesmas assinaturas) + auxiliares do envio. Rodam no navegador e no Node.
// Extensão .ts nos imports: a função da Vercel importa este arquivo e o Node roda o TS removendo só os tipos.
export { escaparXml, montarSvg } from './svg.ts';
export { procurarDadoPessoal, montarJson, validarPedido } from './pedido.ts';
export type { ResultadoPedido } from './pedido.ts';
export { lerArte } from './arte.ts';
export type { ResultadoArte, MimeArte } from './arte.ts';
export { prazoEncerrado, classificarErroPinata } from './envio.ts';
export { LIMITES, PINATA_ORCAMENTO_MS, rotuloBarrado, rotuloReservado } from './regras.ts';
