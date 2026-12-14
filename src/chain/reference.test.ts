// @vitest-environment node
// Fixture osaka gerada uma vez (src/chain/fixtures/runtime-osaka.json), comando:
//   node -e 'const i=require("./src/chain/artifact/certificate.json").solcInput; i.settings.evmVersion="osaka"; process.stdout.write(JSON.stringify(i))' \
//   | ~/Library/Application\ Support/svm/0.8.34/solc-0.8.34 --standard-json   → contracts["contracts/Certificado.sol"].Certificado.evm.deployedBytecode.object
import { describe, expect, it } from 'vitest';
import { deployedBytecode } from './artifact/certificate.json';
import osaka from './fixtures/runtime-osaka.json';
import { matchesWithReference, withoutCbor } from './reference';

const CBOR_SOLC = 'a2646970667358221220' + '11'.repeat(32) + '64736f6c6343000822' + '0033';

describe('semCbor / bateComReferencia', () => {
  it('0x0033 com o prefixo do solc corta os 53 bytes finais', () => {
    expect(withoutCbor('0x6080' + CBOR_SOLC)).toBe('6080');
  });

  it('0x0033 com prefixo errado não corta', () => {
    const wrong = 'a3' + CBOR_SOLC.slice(2);
    expect(withoutCbor('0x6080' + wrong)).toBe('6080' + wrong);
    const withoutSolc = CBOR_SOLC.replace('64736f6c6343', '64736f6c6344');
    expect(withoutCbor('0x6080' + withoutSolc)).toBe('6080' + withoutSolc);
  });

  it('código vazio, curto ou 0x00 não é reconhecido e não lança', () => {
    for (const c of [undefined, '', '0x', '0x00', '0x0033', '0x' + CBOR_SOLC]) expect(matchesWithReference(c)).toBe(false);
  });

  it('cancun e osaka do mesmo solcInput: diferem inteiros, batem sem o CBOR', () => {
    expect(osaka.deployedBytecodeOsaka).not.toBe(deployedBytecode);
    expect(withoutCbor(osaka.deployedBytecodeOsaka)).toBe(withoutCbor(deployedBytecode));
    expect(withoutCbor(deployedBytecode).length).toBe(deployedBytecode.length - 2 - 106);
    expect(matchesWithReference(deployedBytecode)).toBe(true);
    expect(matchesWithReference(osaka.deployedBytecodeOsaka.toUpperCase().replace('0X', '0x'))).toBe(true);
  });

  it('referência + 200 bytes + tamanho 0x00c8 no fim não é reconhecido', () => {
    expect(matchesWithReference(deployedBytecode + 'ab'.repeat(200) + '00c8')).toBe(false);
  });

  it('referência com 1 byte trocado antes do CBOR não é reconhecido', () => {
    const i = 1000;
    const swapped = deployedBytecode.slice(0, i) + (deployedBytecode[i] === '0' ? '1' : '0') + deployedBytecode.slice(i + 1);
    expect(matchesWithReference(swapped)).toBe(false);
  });
});
