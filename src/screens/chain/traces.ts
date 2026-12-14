import { KEY_SESSION, sign } from '../../session/storage';

// Chaves do localStorage que as telas de src/screens/chain/ deixam fora da Sessão.
export const KEY_SUBMISSION = 'espm.envio'; // registro do envio em andamento (protege contra emitir em dobro)
export const KEY_TEAM = 'espm.equipe'; // nome da equipe, só aparece no kit
export const KEY_ASSISTANT_OLD = 'espm.assistente.v1'; // resto do assistente antigo: nada mais escreve nela
export const KEYS_TRACES = [KEY_SUBMISSION, KEY_TEAM, KEY_ASSISTANT_OLD] as const;

export function clearTraces(): void {
  for (const key of KEYS_TRACES) {
    try { localStorage.removeItem(key); } catch { /* sem localStorage: não há rastro a limpar */ }
  }
}

function sessionPresent(): boolean {
  try { return localStorage.getItem(KEY_SESSION) !== null; } catch { return false; }
}

// "Limpar a sessão deste computador" (limparSessao) REMOVE a chave da sessão; a troca de carteira só regrava (gravar).
// Só a passagem de presente para ausente limpa os rastros: uma sessão "vazia" mas presente pode ter um envio
// interrompido, e apagar esse registro liberaria emitir em dobro.
let had = sessionPresent();
sign(() => {
  const ha = sessionPresent();
  if (had && !ha) clearTraces();
  had = ha;
});
