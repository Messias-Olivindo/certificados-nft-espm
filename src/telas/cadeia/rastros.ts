import { CHAVE_SESSAO, assinar } from '../../sessao/armazenamento';

// Chaves do localStorage que as telas de src/telas/cadeia/ deixam fora da Sessão.
export const CHAVE_ENVIO = 'espm.envio'; // registro do envio em andamento (protege contra emitir em dobro)
export const CHAVE_EQUIPE = 'espm.equipe'; // nome da equipe, só aparece no kit
export const CHAVE_ASSISTENTE_ANTIGO = 'espm.assistente.v1'; // resto do assistente antigo: nada mais escreve nela
export const CHAVES_RASTROS = [CHAVE_ENVIO, CHAVE_EQUIPE, CHAVE_ASSISTENTE_ANTIGO] as const;

export function limparRastros(): void {
  for (const chave of CHAVES_RASTROS) {
    try { localStorage.removeItem(chave); } catch { /* sem localStorage: não há rastro a limpar */ }
  }
}

function sessaoPresente(): boolean {
  try { return localStorage.getItem(CHAVE_SESSAO) !== null; } catch { return false; }
}

// "Limpar a sessão deste computador" (limparSessao) REMOVE a chave da sessão; a troca de carteira só regrava (gravar).
// Só a passagem de presente para ausente limpa os rastros: uma sessão "vazia" mas presente pode ter um envio
// interrompido, e apagar esse registro liberaria emitir em dobro.
let havia = sessaoPresente();
assinar(() => {
  const ha = sessaoPresente();
  if (havia && !ha) limparRastros();
  havia = ha;
});
