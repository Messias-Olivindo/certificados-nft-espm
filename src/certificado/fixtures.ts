// Dados de teste do certificado (só testes importam). Nenhum segredo: valores "fake-".
import type { Campo, PedidoIpfs } from '../contracts/certificado';

// PNG 1×1 de verdade (IHDR, IDAT e IEND com CRC; o CRC é conferido em node.test.ts).
export const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
// JPEG 1×1 de verdade (baseline, SOI…EOI; gerado do PNG acima com `sips` do macOS e sem os segmentos APPn/EXIF).
export const JPEG_1X1 = '/9j/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9sAQwAbGxsbGxsvGxsvQi8vL0JZQkJCQllwWVlZWVlwiHBwcHBwcIiIiIiIiIiIo6Ojo6Ojvr6+vr7V1dXV1dXV1dXV/9sAQwEhIyM2MjZdMjJd35d8l9/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f39/f/90ABAAB/9oADAMBAAIRAxEAPwCSiiivQJP/2Q==';
export const GIF = btoa('GIF89a\x01\x00\x01\x00');

export const campo = (extra: Partial<Campo> = {}): Campo => ({
  id: 'titulo', rotulo: 'Título', valor: 'Trilha de Cripto', naImagem: true,
  x: 50, y: 40, tamanho: 'G', cor: 'escura', ...extra,
});

export const pedido = (extra: Partial<PedidoIpfs> = {}): PedidoIpfs => ({
  codigoTurma: 'fake-codigo-turma-123',
  nome: 'Certificado Trilha de Cripto',
  descricao: 'Conclusão da trilha de cripto da Finance ESPM.',
  fundo: { tipo: 'modelo' },
  campos: [
    campo(),
    campo({ id: 'emissor', rotulo: 'Emissor', valor: 'Finance ESPM', naImagem: true, x: 25, y: 80, tamanho: 'P', cor: 'clara' }),
    campo({ id: 'data', rotulo: 'Data', valor: '2026-12-14', naImagem: false, x: 75, y: 80, tamanho: 'M' }),
  ],
  ...extra,
});

// Atributos de evento (on*) dentro de tags. "<" do texto sai escapado, então todo "<...>" é tag de verdade.
export const atributosDeEvento = (svg: string) => svg.match(/<[^>]*\son[a-z]+\s*=[^>]*>/gi) ?? [];

// Prova no DOM (jsdom): XML válido, sem <script>, sem atributo on*, sem recurso externo.
export function inspecionarSvg(svg: string) {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const todos = [...doc.getElementsByTagName('*')];
  return {
    doc,
    erros: doc.getElementsByTagName('parsererror').length,
    scripts: doc.getElementsByTagName('script').length,
    eventos: todos.flatMap((el) => [...el.attributes].filter((a) => /^on/i.test(a.name)).map((a) => a.name)),
  };
}
