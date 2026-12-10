import { expect, it } from 'vitest';
import type { Endereco, TokenInfo } from '../contracts/tipos';
import { montarKit, resumoTrava } from './montarKit';

const C = '0x7a3F000000000000000000000000000000009c21' as Endereco;
const tok = (id: bigint, reverteu: boolean): TokenInfo => ({ contrato: C, id, dono: C, tokenURI: 'ipfs://x', locked: true, trava: { reverteu, erro: reverteu ? 'Intransferivel' : undefined } });

it('um token que NÃO recusou derruba o resumo da trava', () => {
  expect(resumoTrava([tok(0n, true), tok(1n, false)])).toBe('NÃO recusou');
  expect(resumoTrava([tok(0n, true), tok(1n, true)])).toBe('recusado (Intransferivel)');
  expect(resumoTrava([])).toBe('NÃO recusou');
});

it('monta páginas públicas /c/<contrato>/<id>', () => {
  const k = montarKit({ equipe: 'EQ', contrato: C, dono: C, linkExplorador: 'u', tokens: [tok(0n, true), tok(1n, true)], origem: 'https://s.app' });
  expect(k.paginasPublicas).toEqual([`https://s.app/c/${C}/0`, `https://s.app/c/${C}/1`]);
});
