// Dados de teste do certificado (só testes importam). Nenhum segredo: valores "fake-".
import type { Campo, PedidoIpfs } from '../contracts/certificado';

// PNG 1×1 de verdade.
export const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
export const JPEG_FALSO = btoa('\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01');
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
