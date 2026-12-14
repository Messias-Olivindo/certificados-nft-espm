import type { Abi, Hex } from 'viem';
// Só o leve entra no chunk principal (a página pública usa reconhecido/lerToken). solcInput e bytecode
// de criação vêm por import dinâmico do texto (?raw, outro id de módulo), para o bundler não juntar os dois.
import { abi, deployedBytecode, solcVersion, evmVersion } from './artifact/certificate.json';

export const ABI = abi as Abi;
export const SOLC_VERSION: string = solcVersion;
export const EVM_VERSION: string = evmVersion;

// Metadado CBOR que o solc põe no fim do runtime (51 bytes + 2 de tamanho = 0x0033):
// a2 64 'ipfs' 58 22 <34 bytes do hash> 64 'solc' 43 <3 bytes da versão> 00 33
const SIZE_CBOR = 53 * 2; // em caracteres hex
const CBOR_START = 'a264697066735822';
const SOLC_CBOR = '64736f6c6343';
const POSITION_SOLC = 42 * 2; // depois de a2 64 'ipfs' 58 22 (8 bytes) e do hash (34)

/** Runtime sem o metadado CBOR final, só se ele tiver o formato exato do solc; senão o código inteiro. */
export function withoutCbor(code: string): string {
  const h = code.toLowerCase().startsWith('0x') ? code.toLowerCase().slice(2) : code.toLowerCase();
  if (h.length < SIZE_CBOR || !h.endsWith('0033')) return h;
  const cbor = h.slice(-SIZE_CBOR);
  if (!cbor.startsWith(CBOR_START) || cbor.slice(POSITION_SOLC, POSITION_SOLC + SOLC_CBOR.length) !== SOLC_CBOR) return h;
  return h.slice(0, -SIZE_CBOR);
}

const REFERENCE = withoutCbor(deployedBytecode);

/** Selo "reconhecido": o código bate com o Certificado.sol de referência (cancun ou osaka, qualquer metadado). */
export function matchesWithReference(code: string | undefined): boolean {
  if (!code || code.length <= 4) return false;
  return withoutCbor(code) === REFERENCE;
}

export interface CompleteArtifact {
  bytecode: Hex;
  solcInput: { sources: Record<string, { content: string }> };
  solcVersion: string;
  sourceName: string;
  contractName: string;
}

let complete: Promise<CompleteArtifact> | undefined;
let source: string | undefined;

export function loadComplete(): Promise<CompleteArtifact> {
  complete ??= import('./artifact/certificate.json?raw').then(m => {
    const a = JSON.parse(m.default) as CompleteArtifact;
    source = a.solcInput.sources[a.sourceName].content;
    return a;
  });
  return complete;
}

/** Fonte do Certificado.sol, se o artefato completo já carregou (o linkRemix é síncrono). */
export const sourceLoaded = () => source;
