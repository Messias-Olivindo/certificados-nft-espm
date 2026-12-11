import { describe, expect, it } from 'vitest';
import type { Campo, Fundo } from '../contracts/certificado';
import { escaparXml, montarSvg } from './index';
import { JPEG_1X1, GIF, PNG_1X1, atributosDeEvento, campo, inspecionarSvg } from './fixtures';

const textoSvg = (svg: string) => [...inspecionarSvg(svg).doc.getElementsByTagName('text')].map((t) => t.textContent);

describe('escaparXml (item 2)', () => {
  it('escapa & < > " \'', () => {
    expect(escaparXml(`a & b < c > d " e ' f`)).toBe('a &amp; b &lt; c &gt; d &quot; e &apos; f');
  });

  it.each([
    ['script', '</text><script>alert(1)</script>'],
    ['e comercial', 'Finance & Cripto'],
    ['emoji', 'Equipe 🚀👩🏽‍💻'],
    ['200 caracteres', 'x<&'.repeat(66) + 'ab'],
    ['controles U+0000 e U+0008', 'a\u0000b\u0008c'],
  ])('%s: sai como texto e o SVG continua válido', (_, valor) => {
    const svg = montarSvg({ tipo: 'modelo' }, [campo({ valor })]);
    const r = inspecionarSvg(svg);
    expect(r.erros).toBe(0);
    expect(r.scripts).toBe(0);
    expect(r.eventos).toEqual([]);
    expect(textoSvg(svg)).toEqual([valor.replaceAll('\u0000', '').replaceAll('\u0008', '')]);
  });

  it('remove o que o XML 1.0 não aceita (controles, FFFE/FFFF, surrogate solto) e mantém emoji', () => {
    expect(escaparXml('a\u0000\u0008\u000B\u000C\u001F￾￿b')).toBe('ab');
    expect(escaparXml('x\uD800y\uDC00z')).toBe('xyz');
    expect(escaparXml('\t\n\r🚀')).toBe('\t\n\r🚀');
  });
});

describe('montarSvg (item 4)', () => {
  const campos: Campo[] = [
    campo({ id: 'a', valor: 'Grande escura', x: 50, y: 40, tamanho: 'G', cor: 'escura' }),
    campo({ id: 'b', valor: 'Media clara', x: 12.345, y: 100, tamanho: 'M', cor: 'clara' }),
    campo({ id: 'c', valor: 'Pequena', x: 0, y: 0, tamanho: 'P', cor: 'escura' }),
    campo({ id: 'd', valor: 'Fora da imagem', naImagem: false }),
  ];

  it('1600×1131, fonte do sistema, XML válido', () => {
    const svg = montarSvg({ tipo: 'modelo' }, campos);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1131" viewBox="0 0 1600 1131">')).toBe(true);
    expect(svg).toContain('font-family="system-ui, Arial, sans-serif"');
    expect(inspecionarSvg(svg).erros).toBe(0);
  });

  it('só os campos com naImagem, no centro (%), tamanho e cor da tabela', () => {
    const textos = [...inspecionarSvg(montarSvg({ tipo: 'modelo' }, campos)).doc.getElementsByTagName('text')];
    expect(textos.map((t) => t.textContent)).toEqual(['Grande escura', 'Media clara', 'Pequena']);
    const attrs = textos.map((t) => ['x', 'y', 'font-size', 'fill', 'text-anchor', 'dominant-baseline'].map((a) => t.getAttribute(a)));
    expect(attrs).toEqual([
      ['800.00', '452.40', '88', '#0B2545', 'middle', 'central'],
      ['197.52', '1131.00', '56', '#F7F5F0', 'middle', 'central'],
      ['0.00', '0.00', '36', '#0B2545', 'middle', 'central'],
    ]);
  });

  it('nenhum id, rótulo ou outro valor do pedido em atributo', () => {
    const svg = montarSvg({ tipo: 'modelo' }, [campo({ id: 'id-secreto', rotulo: 'RotuloSecreto', valor: 'v' })]);
    expect(svg).not.toContain('id-secreto');
    expect(svg).not.toContain('RotuloSecreto');
  });

  it('modelo pronto só com formas, na paleta de contracts/ui.md', () => {
    const svg = montarSvg({ tipo: 'modelo' }, []);
    const cores = new Set(svg.match(/#[0-9A-F]{6}/gi));
    expect([...cores].every((c) => ['#F7F5F0', '#0B2545', '#13315C', '#D9DEE7', '#1A5FD0'].includes(c))).toBe(true);
    expect(cores).toContain('#F7F5F0');
    expect(cores).toContain('#1A5FD0');
    expect(svg).not.toContain('<image');
  });

  it('arte cobre a moldura (slice), com href refeito dos bytes e mime pela assinatura', () => {
    const svg = montarSvg({ tipo: 'arte', base64: PNG_1X1 }, campos);
    const img = inspecionarSvg(svg).doc.getElementsByTagName('image')[0];
    expect(img.getAttribute('href')).toBe(`data:image/png;base64,${PNG_1X1}`);
    expect([img.getAttribute('x'), img.getAttribute('y'), img.getAttribute('width'), img.getAttribute('height')]).toEqual(['0', '0', '1600', '1131']);
    expect(img.getAttribute('preserveAspectRatio')).toBe('xMidYMid slice');
    expect(svg).not.toContain('stroke="#0B2545"'); // sem moldura do modelo por baixo
    expect(montarSvg({ tipo: 'arte', base64: JPEG_1X1 }, [])).toContain(`href="data:image/jpeg;base64,${JPEG_1X1}"`);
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
    expect(() => montarSvg({ tipo: 'arte', base64 }, [campo()])).toThrow(new Error('A arte não é um PNG ou JPG válido (base64 inválido).'));
  });

  it('nenhum recurso externo', () => {
    for (const svg of [montarSvg({ tipo: 'modelo' }, campos), montarSvg({ tipo: 'arte', base64: PNG_1X1 }, campos)]) {
      expect(svg).not.toMatch(/<link|@import|url\(|https?:\/\/(?!www\.w3\.org\/2000\/svg")|<script|<foreignObject|xlink:href|<style/i);
    }
  });
});

describe('pedido hostil não vira atributo (item 2b, M1b-1)', () => {
  const hostis: [string, Fundo, Campo[]][] = [
    ['x string com aspas', { tipo: 'modelo' }, [campo({ x: '50" onload="x' as unknown as number })]],
    ['tamanho com tag', { tipo: 'modelo' }, [campo({ tamanho: 'G"><script>alert(1)</script>' as unknown as Campo['tamanho'] })]],
    ['cor com aspas', { tipo: 'modelo' }, [campo({ cor: 'clara" onclick="x' as unknown as Campo['cor'] })]],
    ['mime falso no pedido', { tipo: 'arte', base64: PNG_1X1, mime: 'image/png" onload="x' } as unknown as Fundo, [campo()]],
    ['x Infinity, y null', { tipo: 'modelo' }, [campo({ x: Infinity, y: null as unknown as number })]],
    ['x -1, y 101', { tipo: 'modelo' }, [campo({ x: -1, y: 101 })]],
  ];

  it.each(hostis)('%s: SVG válido, sem on*, sem <script>', (_, fundo, campos) => {
    const svg = montarSvg(fundo, campos);
    const r = inspecionarSvg(svg);
    expect(r.erros).toBe(0);
    expect(r.scripts).toBe(0);
    expect(r.eventos).toEqual([]);
    expect(atributosDeEvento(svg)).toEqual([]);
    expect(svg).not.toMatch(/="[^"]*\s+on[a-z]+=/); // nenhuma aspa do pedido abriu atributo novo
  });

  it('valores fora da regra caem no padrão: 50 / limite 0-100 / M / escura', () => {
    const svg = montarSvg({ tipo: 'modelo' }, [
      campo({ x: '50" onload="x' as unknown as number, y: Infinity, tamanho: 'X' as Campo['tamanho'], cor: 'roxa' as Campo['cor'] }),
      campo({ x: -1, y: 101 }),
    ]);
    const [a, b] = [...inspecionarSvg(svg).doc.getElementsByTagName('text')];
    expect([a.getAttribute('x'), a.getAttribute('y'), a.getAttribute('font-size'), a.getAttribute('fill')]).toEqual(['800.00', '565.50', '56', '#0B2545']);
    expect([b.getAttribute('x'), b.getAttribute('y')]).toEqual(['0.00', '1131.00']);
  });

  // Base64 hostil não gera SVG nenhum (lança acima); pela função, nada é gerado nem enviado (api/ipfs.test.ts).
  it('base64 com aspas (M1b-1): lança em vez de limpar e recodificar', () => {
    expect(() => montarSvg({ tipo: 'arte', base64: 'iVBORw0KGgoAAAA" onerror="x"' }, [])).toThrow(/PNG ou JPG/);
  });
});
