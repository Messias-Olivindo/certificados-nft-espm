import type { Abi, Hex } from 'viem';
// Só o leve entra no chunk principal (a página pública usa reconhecido/lerToken). solcInput e bytecode
// de criação vêm por import dinâmico do texto (?raw, outro id de módulo), para o bundler não juntar os dois.
import { abi, deployedBytecode, solcVersion, evmVersion } from './artefato/certificado.json';

export const ABI = abi as Abi;
export const SOLC_VERSAO: string = solcVersion;
export const EVM_VERSAO: string = evmVersion;

// Metadado CBOR que o solc põe no fim do runtime (51 bytes + 2 de tamanho = 0x0033):
// a2 64 'ipfs' 58 22 <34 bytes do hash> 64 'solc' 43 <3 bytes da versão> 00 33
const TAMANHO_CBOR = 53 * 2; // em caracteres hex
const INICIO_CBOR = 'a264697066735822';
const SOLC_CBOR = '64736f6c6343';
const POSICAO_SOLC = 42 * 2; // depois de a2 64 'ipfs' 58 22 (8 bytes) e do hash (34)

/** Runtime sem o metadado CBOR final, só se ele tiver o formato exato do solc; senão o código inteiro. */
export function semCbor(codigo: string): string {
  const h = codigo.toLowerCase().startsWith('0x') ? codigo.toLowerCase().slice(2) : codigo.toLowerCase();
  if (h.length < TAMANHO_CBOR || !h.endsWith('0033')) return h;
  const cbor = h.slice(-TAMANHO_CBOR);
  if (!cbor.startsWith(INICIO_CBOR) || cbor.slice(POSICAO_SOLC, POSICAO_SOLC + SOLC_CBOR.length) !== SOLC_CBOR) return h;
  return h.slice(0, -TAMANHO_CBOR);
}

const REFERENCIA = semCbor(deployedBytecode);

/** Selo "reconhecido": o código bate com o Certificado.sol de referência (cancun ou osaka, qualquer metadado). */
export function bateComReferencia(codigo: string | undefined): boolean {
  if (!codigo || codigo.length <= 4) return false;
  return semCbor(codigo) === REFERENCIA;
}

export interface ArtefatoCompleto {
  bytecode: Hex;
  solcInput: { sources: Record<string, { content: string }> };
  solcVersion: string;
  sourceName: string;
  contractName: string;
}

let completo: Promise<ArtefatoCompleto> | undefined;
let fonte: string | undefined;

export function carregarCompleto(): Promise<ArtefatoCompleto> {
  completo ??= import('./artefato/certificado.json?raw').then(m => {
    const a = JSON.parse(m.default) as ArtefatoCompleto;
    fonte = a.solcInput.sources[a.sourceName].content;
    return a;
  });
  return completo;
}

/** Fonte do Certificado.sol, se o artefato completo já carregou (o linkRemix é síncrono). */
export const fonteCarregada = () => fonte;
