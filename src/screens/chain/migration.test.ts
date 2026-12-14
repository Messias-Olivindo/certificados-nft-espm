// @vitest-environment node
// T-10 item 8: src/screens/assistente/ acabou; nada importa dela nem usa a chave do assistente antigo.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..'); // src/
function code(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'contracts' ? [] : code(path); // contracts/ só tem comentário
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []; // só código, não testes
  });
}

it('a pasta src/screens/assistant/ não existe mais', () => {
  expect(existsSync(join(ROOT, 'screens', 'assistant'))).toBe(false);
});

it('nenhum código importa de screens/assistant', () => {
  const culprits = code(ROOT).filter(
    (f) => /from\s+['"][^'"]*\/assistant\//.test(readFileSync(f, 'utf8')),
  );
  expect(culprits).toEqual([]);
});

it('a chave espm.assistente.v1 só aparece em rastros.ts (lista de limpeza)', () => {
  const culprits = code(ROOT).filter((f) => !f.endsWith('traces.ts') && readFileSync(f, 'utf8').includes('espm.assistente.v1'));
  expect(culprits).toEqual([]);
});

// Item 9: das pastas desta tarefa, nenhum código (fora testes) usa sessionStorage nem dangerouslySetInnerHTML,
// e de src/contracts/ só entra tipo (os `declare function` de lá não têm corpo: importar valor derruba o build).
const MY = ['screens/chain', 'kit', 'metadata'].map((d) => join(ROOT, d));
const OF_MODULE_ISSUE = ['IssueModule.tsx', 'PublishModule.tsx', 'ProofModule.tsx', 'useChainState.ts'].map((f) => join(ROOT, 'screens', 'home', f));
const myFiles = () => [...MY.flatMap(code), ...OF_MODULE_ISSUE];

it('sem sessionStorage nem dangerouslySetInnerHTML', () => {
  const culprits = myFiles().filter((f) => /sessionStorage|dangerouslySetInnerHTML/.test(readFileSync(f, 'utf8')));
  expect(culprits).toEqual([]);
});

it('de src/contracts/ só `import type`', () => {
  const value = /^import\s+(?!type\b)[^;]*from\s+['"][^'"]*contracts\//m;
  expect(myFiles().filter((f) => value.test(readFileSync(f, 'utf8')))).toEqual([]);
});
