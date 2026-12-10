import { expect, it } from 'vitest';
import type { Endereco, Kit } from '../contracts/tipos';
import { formatarKit } from './formatarKit';

const C = '0x7a3F000000000000000000000000000000009c21' as Endereco;
const D1 = '0x51bE0000000000000000000000000000000004aa' as Endereco;
const D2 = '0x62cF0000000000000000000000000000000005bb' as Endereco;
const kit: Kit = {
  equipe: 'EQ-01', contrato: C, dono: D1, linkExplorador: `https://sepolia.etherscan.io/address/${C}`,
  cidArte: 'bafyARTE', cidJson: 'bafyJSON',
  tokens: [{ id: 0n, dono: D1, locked: true }, { id: 1n, dono: D2, locked: true }],
  trava: 'recusado (CertificadoIntransferivel)',
  paginasPublicas: [`https://site.app/c/${C}/0`, `https://site.app/c/${C}/1`],
};

it('tem os 4 blocos na ordem, e todos os dados', () => {
  const t = formatarKit(kit);
  const pos = ['1. Contrato', '2. Arte e metadado', '3. Certificados emitidos', '4. Decisões: escrever à parte'].map((b) => t.indexOf(b));
  expect(pos.every((p) => p >= 0)).toBe(true);
  expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  for (const s of [C, kit.linkExplorador, D1, D2, 'ipfs://bafyARTE', 'ipfs://bafyJSON', kit.trava, ...kit.paginasPublicas,
    'Token 0 · dono ' + D1 + ' · locked: sim', 'Token 1 · dono ' + D2 + ' · locked: sim']) expect(t).toContain(s);
});

it('bloco 1 traz o dono do kit na linha própria (o endereço também aparece nos tokens, por isso a linha inteira)', () => {
  const bloco1 = formatarKit(kit).split('2. Arte')[0];
  expect(bloco1).toContain(`Dono (quem publicou): ${D1}`);
});

it('trava "NÃO recusou" aparece; sem equipe não quebra o título', () => {
  const t = formatarKit({ ...kit, equipe: '', trava: 'NÃO recusou' });
  expect(t).toContain('NÃO recusou');
  expect(t.startsWith('KIT DE ENTREGA\n')).toBe(true);
});
