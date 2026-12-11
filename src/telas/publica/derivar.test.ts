import { expect, it } from 'vitest';
import { ALTURA_EMBED, contratoValido, decidirImagem, idValido, normalizar, trechoIframe, urlCanonica } from './derivar';

const C = '0x7a3F000000000000000000000000000000009c21';
const G = ['https://gw.test/ipfs/'];

it('imagem: só ipfs:// vira src', () => {
  expect(decidirImagem('ipfs://bafyArte', G)).toEqual({ tipo: 'ipfs', srcs: ['https://gw.test/ipfs/bafyArte'] });
  expect(decidirImagem('ipfs://bafyArte', ['https://a/ipfs/', 'https://b/ipfs/'])).toEqual({ tipo: 'ipfs', srcs: ['https://a/ipfs/bafyArte', 'https://b/ipfs/bafyArte'] });
  expect(decidirImagem('javascript:alert(1)', G)).toEqual({ tipo: 'fora', url: 'javascript:alert(1)' });
  expect(decidirImagem('https://evil.test/a.png', G).tipo).toBe('fora');
  expect(decidirImagem('data:image/svg+xml,<svg onload=alert(1)>', G).tipo).toBe('fora');
  expect(decidirImagem('ipfs://bafy', []).tipo).toBe('sem-gateway');
});
it('normalizar ignora tipos errados e corta tamanhos', () => {
  const v = normalizar({ name: 5, description: 'd'.repeat(3000), attributes: [{ trait_type: 'A', value: 'b'.repeat(300) }, { trait_type: 1, value: 'x' }, 'lixo'] });
  expect(v.name).toBeUndefined();
  expect(v.description).toHaveLength(2000);
  expect(v.attributes).toEqual([{ trait_type: 'A', value: 'b'.repeat(200) }]);
  expect(normalizar({ attributes: 'x' }).attributes).toEqual([]);
  expect(normalizar(null).attributes).toEqual([]);
});
it('normalizar: atributo numérico e booleano viram texto; objeto, array, null e NaN/Infinity continuam ignorados', () => {
  const v = normalizar({ attributes: [
    { trait_type: 'Ano', value: 2026 }, { trait_type: 'Ativo', value: true },
    { trait_type: 'O', value: {} }, { trait_type: 'A', value: [1] }, { trait_type: 'N', value: null },
    { trait_type: 'X', value: NaN }, { trait_type: 'Y', value: Infinity },
  ] });
  expect(v.attributes).toEqual([{ trait_type: 'Ano', value: '2026' }, { trait_type: 'Ativo', value: 'true' }]);
});
it('validação de link', () => {
  expect(contratoValido(C)).toBe(true);
  expect(contratoValido('0x123')).toBe(false);
  expect(idValido('0')).toBe(true);
  expect(idValido(String((1n << 256n) - 1n))).toBe(true);
  expect(idValido(String(1n << 256n))).toBe(false);
  expect(idValido('9'.repeat(80))).toBe(false);
  expect(idValido('01')).toBe(false);
  expect(['-1', '1.5', '01', '', '1e3', '0x1'].some(idValido)).toBe(false);
});
it('trecho e URL canonical trazem contrato e id reais', () => {
  expect(ALTURA_EMBED).toBe(510); // medido no QA: com 560 o certificado não cabe sem rolar a página que embute
  expect(urlCanonica(C, '7')).toBe(`https://certificados-espm.vercel.app/c/${C}/7`);
  expect(trechoIframe(C, '7')).toBe(`<iframe src="https://certificados-espm.vercel.app/c/${C}/7?embed=1" width="420" height="510" style="border:0" title="Certificado"></iframe>`);
});
