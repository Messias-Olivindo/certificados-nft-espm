// Grava public/version.json = {"sha": ...} antes do build: COMMIT_SHA > VERCEL_GIT_COMMIT_SHA > git rev-parse HEAD > "dev".
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

let sha = process.env.COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA;
if (!sha) {
  try { sha = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); }
  catch { sha = 'dev'; }
}
mkdirSync('public', { recursive: true });
writeFileSync('public/version.json', JSON.stringify({ sha }) + '\n');
console.log(`version.json: ${sha}`);
