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
    return /\.(ts|tsx)$/.test(nome) ? [caminho] : [];
  });
}

it('a pasta src/telas/assistente/ não existe mais', () => {
  expect(existsSync(join(RAIZ, 'telas', 'assistente'))).toBe(false);
});

it('nenhum código importa de telas/assistente', () => {
  const culpados = codigo(RAIZ).filter(
    (f) => !f.endsWith('migracao.test.ts') && /from\s+['"][^'"]*\/assistente\//.test(readFileSync(f, 'utf8')),
  );
  expect(culpados).toEqual([]);
});

it('a chave espm.assistente.v1 só aparece em rastros.ts (lista de limpeza)', () => {
  const culpados = codigo(RAIZ).filter((f) => !f.endsWith('migracao.test.ts') && !f.endsWith('rastros.ts') && readFileSync(f, 'utf8').includes('espm.assistente.v1'));
  expect(culpados).toEqual([]);
});
