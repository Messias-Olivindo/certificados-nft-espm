import { describe, expect, it } from 'vitest';
import type { Field, Background } from '../contracts/certificate';
import { escapeXml, buildSvg } from './index';
import { JPEG_1X1, GIF, PNG_1X1, attributesOfEvent, field, inspectSvg } from './fixtures';

const textSvg = (svg: string) => [...inspectSvg(svg).doc.getElementsByTagName('text')].map((t) => t.textContent);

describe('escaparXml (item 2)', () => {
  it('escapa & < > " \'', () => {
    expect(escapeXml(`a & b < c > d " e ' f`)).toBe('a &amp; b &lt; c &gt; d &quot; e &apos; f');
  });

  it.each([
    ['script', '</text><script>alert(1)</script>'],
    ['e comercial', 'Finance & Cripto'],
    ['emoji', 'Equipe 🚀👩🏽‍💻'],
    ['200 caracteres', 'x<&'.repeat(66) + 'ab'],
    ['controles U+0000 e U+0008', 'a\u0000b\u0008c'],
  ])('%s: sai como texto e o SVG continua válido', (_, value) => {
    const svg = buildSvg({ tipo: 'modelo' }, [field({ valor: value })]);
    const r = inspectSvg(svg);
    expect(r.erros).toBe(0);
    expect(r.scripts).toBe(0);
    expect(r.eventos).toEqual([]);
    expect(textSvg(svg)).toEqual([value.replaceAll('\u0000', '').replaceAll('\u0008', '')]);
  });

  it('remove o que o XML 1.0 não aceita (controles, FFFE/FFFF, surrogate solto) e mantém emoji', () => {
    expect(escapeXml('a\u0000\u0008\u000B\u000C\u001F￾￿b')).toBe('ab');
    expect(escapeXml('x\uD800y\uDC00z')).toBe('xyz');
    expect(escapeXml('\t\n\r🚀')).toBe('\t\n\r🚀');
  });
});

describe('montarSvg (item 4)', () => {
  const fields: Field[] = [
    field({ id: 'a', valor: 'Grande escura', x: 50, y: 40, tamanho: 'G', cor: 'escura' }),
    field({ id: 'b', valor: 'Media clara', x: 12.345, y: 100, tamanho: 'M', cor: 'clara' }),
    field({ id: 'c', valor: 'Pequena', x: 0, y: 0, tamanho: 'P', cor: 'escura' }),
    field({ id: 'd', valor: 'Fora da imagem', naImagem: false }),
  ];

  it('1600×1131, fonte do sistema, XML válido', () => {
    const svg = buildSvg({ tipo: 'modelo' }, fields);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1131" viewBox="0 0 1600 1131">')).toBe(true);
    expect(svg).toContain('font-family="system-ui, Arial, sans-serif"');
    expect(inspectSvg(svg).erros).toBe(0);
  });

  it('só os campos com naImagem, no centro (%), tamanho e cor da tabela', () => {
    const texts = [...inspectSvg(buildSvg({ tipo: 'modelo' }, fields)).doc.getElementsByTagName('text')];
    expect(texts.map((t) => t.textContent)).toEqual(['Grande escura', 'Media clara', 'Pequena']);
    const attrs = texts.map((t) => ['x', 'y', 'font-size', 'fill', 'text-anchor', 'dominant-baseline'].map((a) => t.getAttribute(a)));
    expect(attrs).toEqual([
      ['800.00', '452.40', '88', '#0B2545', 'middle', 'central'],
      ['197.52', '1131.00', '56', '#F7F5F0', 'middle', 'central'],
      ['0.00', '0.00', '36', '#0B2545', 'middle', 'central'],
    ]);
  });

  it('nenhum id, rótulo ou outro valor do pedido em atributo', () => {
    const svg = buildSvg({ tipo: 'modelo' }, [field({ id: 'id-secreto', rotulo: 'RotuloSecreto', valor: 'v' })]);
    expect(svg).not.toContain('id-secreto');
    expect(svg).not.toContain('RotuloSecreto');
  });

  it('modelo pronto só com formas, na paleta de contracts/ui.md', () => {
    const svg = buildSvg({ tipo: 'modelo' }, []);
    const colors = new Set(svg.match(/#[0-9A-F]{6}/gi));
    expect([...colors].every((c) => ['#F7F5F0', '#0B2545', '#13315C', '#D9DEE7', '#1A5FD0'].includes(c))).toBe(true);
    expect(colors).toContain('#F7F5F0');
    expect(colors).toContain('#1A5FD0');
    expect(svg).not.toContain('<image');
  });

  it('arte cobre a moldura (slice), com href refeito dos bytes e mime pela assinatura', () => {
    const svg = buildSvg({ tipo: 'arte', base64: PNG_1X1 }, fields);
    const img = inspectSvg(svg).doc.getElementsByTagName('image')[0];
    expect(img.getAttribute('href')).toBe(`data:image/png;base64,${PNG_1X1}`);
    expect([img.getAttribute('x'), img.getAttribute('y'), img.getAttribute('width'), img.getAttribute('height')]).toEqual(['0', '0', '1600', '1131']);
    expect(img.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');
    expect(svg).not.toContain('stroke="#0B2545"'); // sem moldura do modelo por baixo
    expect(buildSvg({ tipo: 'arte', base64: JPEG_1X1 }, [])).toContain(`href="data:image/jpeg;base64,${JPEG_1X1}"`);
  });

  // T07-07: a mesma checagem estrita do lerArte; nunca perde bytes em silêncio nem cai para o modelo.
  it.each([
    ['GIF', GIF],
    ['vazio', ''],
    ['lixo', '!!!'],
    ['1 caractere', 'A'],
    ['URL-safe (-_)', JPEG_1X1.replace(/\+/g, '-').replace(/\//g, '_')],
    ['espaço no meio', `${PNG_1X1.slice(0, 8)} ${PNG_1X1.slice(8)}`],
    ['aspas', 'iVBORw0KGgoAAAA" onerror="x"'],
    ['data: na frente', `data:image/png;base64,${PNG_1X1}`],
    ['sem padding', PNG_1X1.replace(/=+$/, '')],
    ['PNG cortado (sem IEND)', btoa(atob(PNG_1X1).slice(0, -12))],
  ])('arte %s: lança Error em português, nenhum SVG sai', (_, base64) => {
    expect(() => buildSvg({ tipo: 'arte', base64 }, [field()])).toThrow(new Error('A arte não é um PNG ou JPG válido (base64 inválido).'));
  });

  it('nenhum recurso externo', () => {
    for (const svg of [buildSvg({ tipo: 'modelo' }, fields), buildSvg({ tipo: 'arte', base64: PNG_1X1 }, fields)]) {
      expect(svg).not.toMatch(/<link|@import|url\(|https?:\/\/(?!www\.w3\.org\/2000\/svg")|<script|<foreignObject|xlink:href|<style/i);
    }
  });
});

describe('pedido hostil não vira atributo (item 2b, M1b-1)', () => {
  const hostile: [string, Background, Field[]][] = [
    ['x string com aspas', { tipo: 'modelo' }, [field({ x: '50" onload="x' as unknown as number })]],
    ['tamanho com tag', { tipo: 'modelo' }, [field({ tamanho: 'G"><script>alert(1)</script>' as unknown as Field['tamanho'] })]],
    ['cor com aspas', { tipo: 'modelo' }, [field({ cor: 'clara" onclick="x' as unknown as Field['cor'] })]],
    ['mime falso no pedido', { tipo: 'arte', base64: PNG_1X1, mime: 'image/png" onload="x' } as unknown as Background, [field()]],
    ['x Infinity, y null', { tipo: 'modelo' }, [field({ x: Infinity, y: null as unknown as number })]],
    ['x -1, y 101', { tipo: 'modelo' }, [field({ x: -1, y: 101 })]],
  ];

  it.each(hostile)('%s: SVG válido, sem on*, sem <script>', (_, background, fields) => {
    const svg = buildSvg(background, fields);
    const r = inspectSvg(svg);
    expect(r.erros).toBe(0);
    expect(r.scripts).toBe(0);
    expect(r.eventos).toEqual([]);
    expect(attributesOfEvent(svg)).toEqual([]);
    expect(svg).not.toMatch(/="[^"]*\s+on[a-z]+=/); // nenhuma aspa do pedido abriu atributo novo
  });

  it('valores fora da regra caem no padrão: 50 / limite 0-100 / M / escura', () => {
    const svg = buildSvg({ tipo: 'modelo' }, [
      field({ x: '50" onload="x' as unknown as number, y: Infinity, tamanho: 'X' as Field['tamanho'], cor: 'roxa' as Field['cor'] }),
      field({ x: -1, y: 101 }),
    ]);
    const [a, b] = [...inspectSvg(svg).doc.getElementsByTagName('text')];
    expect([a.getAttribute('x'), a.getAttribute('y'), a.getAttribute('font-size'), a.getAttribute('fill')]).toEqual(['800.00', '565.50', '56', '#0B2545']);
    expect([b.getAttribute('x'), b.getAttribute('y')]).toEqual(['0.00', '1131.00']);
  });

  // Base64 hostil não gera SVG nenhum (lança acima); pela função, nada é gerado nem enviado (api/ipfs.test.ts).
  it('base64 com aspas (M1b-1): lança em vez de limpar e recodificar', () => {
    expect(() => buildSvg({ tipo: 'arte', base64: 'iVBORw0KGgoAAAA" onerror="x"' }, [])).toThrow(/PNG ou JPG/);
  });
});
