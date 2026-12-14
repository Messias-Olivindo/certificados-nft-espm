// Funções puras de contracts/certificado.ts (mesmas assinaturas) + auxiliares do envio. Rodam no navegador e no Node.
// Extensão .ts nos imports: o Vite resolve direto; no build da Vercel, "rewriteRelativeImportExtensions" (tsconfig) troca por .js.
export { escapeXml, buildSvg } from './svg.ts';
export { findDataPersonal, buildJson, validateRequest } from './request.ts';
export type { RequestResult } from './request.ts';
export { readArtwork } from './artwork.ts';
export type { ArtworkResult, ArtworkMime } from './artwork.ts';
export { deadlineClosed, classifyErrorPinata } from './submission.ts';
export { LIMITS, PINATA_BUDGET_MS, labelBanned, labelReserved } from './rules.ts';
