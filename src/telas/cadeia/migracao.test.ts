// @vitest-environment node
// T-10 item 8: src/telas/assistente/ acabou; nada importa dela nem usa a chave do assistente antigo.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const RAIZ = join(__dirname, '..', '..'); // src/
function codigo(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return nome === 'contracts' ? [] : codigo(caminho); // contracts/ só tem comentário
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : []; // só código, não testes
  });
}

it('a pasta src/telas/assistente/ não existe mais', () => {
  expect(existsSync(join(RAIZ, 'telas', 'assistente'))).toBe(false);
});

it('nenhum código importa de telas/assistente', () => {
  const culpados = codigo(RAIZ).filter(
    (f) => /from\s+['"][^'"]*\/assistente\//.test(readFileSync(f, 'utf8')),
  );
  expect(culpados).toEqual([]);
});

it('a chave espm.assistente.v1 só aparece em rastros.ts (lista de limpeza)', () => {
  const culpados = codigo(RAIZ).filter((f) => !f.endsWith('rastros.ts') && readFileSync(f, 'utf8').includes('espm.assistente.v1'));
  expect(culpados).toEqual([]);
});

// Item 9: das pastas desta tarefa, nenhum código (fora testes) usa sessionStorage nem dangerouslySetInnerHTML,
// e de src/contracts/ só entra tipo (os `declare function` de lá não têm corpo: importar valor derruba o build).
const MINHAS = ['telas/cadeia', 'kit', 'metadado'].map((d) => join(RAIZ, d));
const DO_MODULO_EMITIR = ['EmitirModulo.tsx', 'PublicarModulo.tsx', 'ProvaModulo.tsx', 'usarEstadoCadeia.ts'].map((f) => join(RAIZ, 'telas', 'inicio', f));
const meusArquivos = () => [...MINHAS.flatMap(codigo), ...DO_MODULO_EMITIR];

it('sem sessionStorage nem dangerouslySetInnerHTML', () => {
  const culpados = meusArquivos().filter((f) => /sessionStorage|dangerouslySetInnerHTML/.test(readFileSync(f, 'utf8')));
  expect(culpados).toEqual([]);
});

it('de src/contracts/ só `import type`', () => {
  const valor = /^import\s+(?!type\b)[^;]*from\s+['"][^'"]*contracts\//m;
  expect(meusArquivos().filter((f) => valor.test(readFileSync(f, 'utf8')))).toEqual([]);
});
