import { expect, it } from 'vitest';
import { HEIGHT_EMBED, contractValid, decideImage, idValid, normalize, snippetIframe, urlCanonical } from './derive';

const C = '0x7a3F000000000000000000000000000000009c21';
const G = ['https://gw.test/ipfs/'];

it('imagem: só ipfs:// vira src', () => {
  expect(decideImage('ipfs://bafyArte', G)).toEqual({ tipo: 'ipfs', srcs: ['https://gw.test/ipfs/bafyArte'] });
  expect(decideImage('ipfs://bafyArte', ['https://a/ipfs/', 'https://b/ipfs/'])).toEqual({ tipo: 'ipfs', srcs: ['https://a/ipfs/bafyArte', 'https://b/ipfs/bafyArte'] });
  expect(decideImage('javascript:alert(1)', G)).toEqual({ tipo: 'fora', url: 'javascript:alert(1)' });
  expect(decideImage('https://evil.test/a.png', G).tipo).toBe('fora');
  expect(decideImage('data:image/svg+xml,<svg onload=alert(1)>', G).tipo).toBe('fora');
  expect(decideImage('ipfs://bafy', []).tipo).toBe('sem-gateway');
});
it('normalizar ignora tipos errados e corta tamanhos', () => {
  const v = normalize({ name: 5, description: 'd'.repeat(3000), attributes: [{ trait_type: 'A', value: 'b'.repeat(300) }, { trait_type: 1, value: 'x' }, 'lixo'] });
  expect(v.name).toBeUndefined();
  expect(v.description).toHaveLength(2000);
  expect(v.attributes).toEqual([{ trait_type: 'A', value: 'b'.repeat(200) }]);
  expect(normalize({ attributes: 'x' }).attributes).toEqual([]);
  expect(normalize(null).attributes).toEqual([]);
});
it('normalizar: atributo numérico e booleano viram texto; objeto, array, null e NaN/Infinity continuam ignorados', () => {
  const v = normalize({ attributes: [
    { trait_type: 'Ano', value: 2026 }, { trait_type: 'Ativo', value: true },
    { trait_type: 'O', value: {} }, { trait_type: 'A', value: [1] }, { trait_type: 'N', value: null },
    { trait_type: 'X', value: NaN }, { trait_type: 'Y', value: Infinity },
  ] });
  expect(v.attributes).toEqual([{ trait_type: 'Ano', value: '2026' }, { trait_type: 'Ativo', value: 'true' }]);
});
it('validação de link', () => {
  expect(contractValid(C)).toBe(true);
  expect(contractValid('0x123')).toBe(false);
  expect(idValid('0')).toBe(true);
  expect(idValid(String((1n << 256n) - 1n))).toBe(true);
  expect(idValid(String(1n << 256n))).toBe(false);
  expect(idValid('9'.repeat(80))).toBe(false);
  expect(idValid('01')).toBe(false);
  expect(['-1', '1.5', '01', '', '1e3', '0x1'].some(idValid)).toBe(false);
});
it('trecho e URL canonical trazem contrato e id reais', () => {
  expect(HEIGHT_EMBED).toBe(510); // medido no QA: com 560 o certificado não cabe sem rolar a página que embute
  expect(urlCanonical(C, '7')).toBe(`https://certificados-espm.vercel.app/c/${C}/7`);
  expect(snippetIframe(C, '7')).toBe(`<iframe src="https://certificados-espm.vercel.app/c/${C}/7?embed=1" width="420" height="510" style="border:0" title="Certificado"></iframe>`);
});
