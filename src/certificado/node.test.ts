// @vitest-environment node
// Item 1: as mesmas funções rodam no Node, sem DOM (a função da Vercel usa estas).
import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type * as Contrato from '../contracts/certificado';
import { escaparXml, lerArte, montarJson, montarSvg, procurarDadoPessoal } from './index';
import { JPEG_1X1, PNG_1X1, atributosDeEvento, campo, pedido } from './fixtures';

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

// T07-38: arte REAL pequena continua aceita. PNG gerado aqui, com CRC de verdade em cada chunk.
const chunk = (tipo: string, dados: Buffer) => {
  const corpo = Buffer.concat([Buffer.from(tipo, 'latin1'), dados]);
  const n = Buffer.alloc(4);
  n.writeUInt32BE(dados.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([n, corpo, crc]);
};
function png2x2(): string {
  const ihdr = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]); // 2×2, 8 bits, RGB
  const linhas = Buffer.from([0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 255, 255, 255]); // filtro 0 + 2 pixels por linha
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(linhas)), chunk('IEND', Buffer.alloc(0)),
  ]);
  return png.toString('base64');
}

describe('arte real pequena (T07-38)', () => {
  it('PNG 2×2 gerado com CRC e os fixtures PNG/JPEG 1×1 passam no lerArte e no montarSvg', () => {
    for (const [b64, mime] of [[png2x2(), 'image/png'], [PNG_1X1, 'image/png'], [JPEG_1X1, 'image/jpeg']] as const) {
      expect(lerArte(b64)).toMatchObject({ ok: true, mime });
      expect(montarSvg({ tipo: 'arte', base64: b64 }, [])).toContain(`href="data:${mime};base64,${b64}"`);
    }
  });

  it('PNG_1X1 é um PNG de verdade: o CRC de cada chunk confere', () => {
    const b = Buffer.from(PNG_1X1, 'base64');
    const tipos: string[] = [];
    for (let i = 8; i < b.length; ) {
      const n = b.readUInt32BE(i);
      tipos.push(b.toString('latin1', i + 4, i + 8));
      expect(b.readUInt32BE(i + 8 + n)).toBe(crc32(b.subarray(i + 4, i + 8 + n)));
      i += 12 + n;
    }
    expect(tipos).toEqual(['IHDR', 'IDAT', 'IEND']);
  });
});
