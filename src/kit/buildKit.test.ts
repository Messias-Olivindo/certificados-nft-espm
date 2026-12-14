import { expect, it } from 'vitest';
import type { Address, TokenInfo } from '../contracts/types';
import { buildKit, summaryLock } from './buildKit';

const C = '0x7a3F000000000000000000000000000000009c21' as Address;
const tok = (id: bigint, reverted: boolean): TokenInfo => ({ contrato: C, id, dono: C, tokenURI: 'ipfs://x', locked: true, trava: { reverteu: reverted, erro: reverted ? 'Intransferivel' : undefined } });

it('um token que NÃO recusou derruba o resumo da trava', () => {
  expect(summaryLock([tok(0n, true), tok(1n, false)])).toBe('NÃO recusou');
  expect(summaryLock([tok(0n, true), tok(1n, true)])).toBe('recusado (Intransferivel)');
  expect(summaryLock([])).toBe('NÃO recusou');
});

it('monta páginas públicas /c/<contrato>/<id>', () => {
  const k = buildKit({ equipe: 'EQ', contrato: C, dono: C, linkExplorador: 'u', tokens: [tok(0n, true), tok(1n, true)], origem: 'https://s.app' });
  expect(k.paginasPublicas).toEqual([`https://s.app/c/${C}/0`, `https://s.app/c/${C}/1`]);
});
