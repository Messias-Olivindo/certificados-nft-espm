// @vitest-environment node
// Item 1: as mesmas funções rodam no Node, sem DOM (a função da Vercel usa estas).
import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type * as Contract from '../contracts/certificate';
import { escapeXml, readArtwork, buildJson, buildSvg, findDataPersonal } from './index';
import { JPEG_1X1, PNG_1X1, attributesOfEvent, field, request } from './fixtures';

// Prova de tipos: as implementações têm as MESMAS assinaturas de contracts/certificado.ts.
const signatures: {
  escaparXml: typeof Contract.escapeXml; procurarDadoPessoal: typeof Contract.findDataPersonal;
  montarSvg: typeof Contract.buildSvg; montarJson: typeof Contract.buildJson;
} = { escaparXml: escapeXml, procurarDadoPessoal: findDataPersonal, montarSvg: buildSvg, montarJson: buildJson };

describe('no Node (sem DOM)', () => {
  it('não há document nem DOMParser aqui', () => {
    expect(typeof document).toBe('undefined');
    expect(typeof DOMParser).toBe('undefined');
    expect(Object.keys(signatures)).toHaveLength(4);
  });

  it('montarSvg com arte e texto hostil', () => {
    const svg = buildSvg({ tipo: 'arte', base64: PNG_1X1 }, [field({ valor: '</text><script>alert(1)</script>' })]);
    expect(svg).toContain(`href="data:image/png;base64,${PNG_1X1}"`);
    expect(svg).toContain('&lt;/text&gt;&lt;script&gt;');
    expect(svg).not.toContain('<script');
    expect(attributesOfEvent(svg)).toEqual([]);
  });

  it('montarJson, procurarDadoPessoal e lerArte', () => {
    expect(buildJson(request(), 'bafy').attributes.at(-1)).toEqual({ trait_type: 'Transferível', value: 'não' });
    expect(findDataPersonal([field({ rotulo: 'Aluno' })], 'C', '')).toMatchObject({ campoId: 'titulo' });
    expect(readArtwork(PNG_1X1)).toMatchObject({ ok: true, mime: 'image/png' });
    expect(escapeXml('a&b')).toBe('a&amp;b');
  });
});

// T07-38: arte REAL pequena continua aceita. PNG gerado aqui, com CRC de verdade em cada chunk.
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const n = Buffer.alloc(4);
  n.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([n, body, crc]);
};
function png2x2(): string {
  const ihdr = Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 2, 0, 0, 0]); // 2×2, 8 bits, RGB
  const rows = Buffer.from([0, 255, 0, 0, 0, 0, 255, 0, 0, 255, 0, 255, 255, 255]); // filtro 0 + 2 pixels por linha
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ]);
  return png.toString('base64');
}

describe('arte real pequena (T07-38)', () => {
  it('PNG 2×2 gerado com CRC e os fixtures PNG/JPEG 1×1 passam no lerArte e no montarSvg', () => {
    for (const [b64, mime] of [[png2x2(), 'image/png'], [PNG_1X1, 'image/png'], [JPEG_1X1, 'image/jpeg']] as const) {
      expect(readArtwork(b64)).toMatchObject({ ok: true, mime });
      expect(buildSvg({ tipo: 'arte', base64: b64 }, [])).toContain(`href="data:${mime};base64,${b64}"`);
    }
  });

  it('PNG_1X1 é um PNG de verdade: o CRC de cada chunk confere', () => {
    const b = Buffer.from(PNG_1X1, 'base64');
    const types: string[] = [];
    for (let i = 8; i < b.length; ) {
      const n = b.readUInt32BE(i);
      types.push(b.toString('latin1', i + 4, i + 8));
      expect(b.readUInt32BE(i + 8 + n)).toBe(crc32(b.subarray(i + 4, i + 8 + n)));
      i += 12 + n;
    }
    expect(types).toEqual(['IHDR', 'IDAT', 'IEND']);
  });
});
