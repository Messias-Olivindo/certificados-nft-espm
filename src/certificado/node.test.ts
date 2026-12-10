// @vitest-environment node
// Item 1: as mesmas funções rodam no Node, sem DOM (a função da Vercel usa estas).
import { describe, expect, it } from 'vitest';
import type * as Contrato from '../contracts/certificado';
import { escaparXml, lerArte, montarJson, montarSvg, procurarDadoPessoal } from './index';
import { PNG_1X1, atributosDeEvento, campo, pedido } from './fixtures';

// Prova de tipos: as implementações têm as MESMAS assinaturas de contracts/certificado.ts.
const assinaturas: {
  escaparXml: typeof Contrato.escaparXml; procurarDadoPessoal: typeof Contrato.procurarDadoPessoal;
  montarSvg: typeof Contrato.montarSvg; montarJson: typeof Contrato.montarJson;
} = { escaparXml, procurarDadoPessoal, montarSvg, montarJson };

describe('no Node (sem DOM)', () => {
  it('não há document nem DOMParser aqui', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof DOMParser).toBe('undefined');
    expect(Object.keys(assinaturas)).toHaveLength(4);
  });

  it('montarSvg com arte e texto hostil', () => {
    const svg = montarSvg({ tipo: 'arte', base64: PNG_1X1 }, [campo({ valor: '</text><script>alert(1)</script>' })]);
    expect(svg).toContain(`href="data:image/png;base64,${PNG_1X1}"`);
    expect(svg).toContain('&lt;/text&gt;&lt;script&gt;');
    expect(svg).not.toContain('<script');
    expect(atributosDeEvento(svg)).toEqual([]);
  });

  it('montarJson, procurarDadoPessoal e lerArte', () => {
    expect(montarJson(pedido(), 'bafy').attributes.at(-1)).toEqual({ trait_type: 'Transferível', value: 'não' });
    expect(procurarDadoPessoal([campo({ rotulo: 'Aluno' })], 'C', '')).toMatchObject({ campoId: 'titulo' });
    expect(lerArte(PNG_1X1)).toMatchObject({ ok: true, mime: 'image/png' });
    expect(escaparXml('a&b')).toBe('a&amp;b');
  });
});
