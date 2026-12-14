import type { Address, IssuanceResult } from '../../contracts/types';
import { NETWORK } from '../../chain/network';
import { KEY_SUBMISSION } from './traces';

export const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const alreadyInBlockchain = (r: IssuanceResult) => r.status === 'emitido' || r.status === 'pulado-ja-tem';

// Junta resultados por membro (o novo substitui o antigo, mantendo a posição).
// Quem já está na blockchain (emitido/pulado) NUNCA volta para pendente/falhou: uma 2ª entrega que falha não apaga o que já foi entregue.
// E 'pulado-ja-tem' nunca substitui 'emitido' (que guarda txHash e tokenId): re-entregar não rebaixa o card do início.
export function merge(base: IssuanceResult[], newValue: IssuanceResult[]): IssuanceResult[] {
  const map = new Map(base.map((r) => [r.membro.toLowerCase(), r]));
  for (const r of newValue) {
    const old = map.get(r.membro.toLowerCase());
    if (old && alreadyInBlockchain(old) && (!alreadyInBlockchain(r) || old.status === 'emitido')) continue;
    map.set(r.membro.toLowerCase(), r);
  }
  return [...map.values()];
}

// Regra do CTO: quando `emitir` termina (ou rejeita), quem continua pendente ou nunca foi reportado vira
// falhou/"não enviado". A tela não depende de o laço da cadeia fazer isso.
// `pendente` com txHash = a transação pode estar no ar: não dá para dizer "não enviado" (e reemitir duplicaria).
export const STATUS_UNKNOWN = 'situação desconhecida: confira a transação no Etherscan';
export const isUncertain = (r: IssuanceResult) => r.status === 'falhou' && r.erro === STATUS_UNKNOWN;

export function applyFailures(results: IssuanceResult[], members: Address[]): IssuanceResult[] {
  const closed = merge(results, []);
  const notSent = (member: Address): IssuanceResult => ({ membro: member, status: 'falhou', erro: 'não enviado' });
  const output = members.map((m) => {
    const r = closed.find((x) => same(x.membro, m));
    if (r?.status === 'pendente' && r.txHash) return { ...r, status: 'falhou' as const, erro: STATUS_UNKNOWN };
    if (r?.status === 'pendente' && r.erro) return { ...r, status: 'falhou' as const }; // motivo vindo da cadeia (ex.: espere a transação pendente)
    return !r || r.status === 'pendente' ? notSent(m) : r;
  });
  return merge(closed, output);
}

type ErrorLike = { code?: unknown; name?: unknown; message?: unknown; cause?: unknown };

// Recusa do usuário na MetaMask (EIP-1193 4001, viem UserRejectedRequestError, ou texto equivalente).
export function isRefusal(e: unknown): boolean {
  let x = e as ErrorLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErrorLike | undefined) {
    if (x.code === 4001 || x.code === 'ACTION_REJECTED' || x.name === 'UserRejectedRequestError') return true;
    if (/user (rejected|denied)|rejected the request|recus/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

// Falha de rede/fetch (viem HttpRequestError/TimeoutError, fetch do navegador).
function isNetwork(e: unknown): boolean {
  let x = e as ErrorLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErrorLike | undefined) {
    if (/^(HttpRequestError|TimeoutError|WebSocketRequestError)$/.test(String(x.name ?? ''))) return true;
    if (/fetch|network|timeout|timed out|ECONN|offline/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

// Saldo curto (viem InsufficientFundsError ou texto equivalente da MetaMask).
function isBalance(e: unknown): boolean {
  let x = e as ErrorLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErrorLike | undefined) {
    if (x.name === 'InsufficientFundsError') return true;
    if (/insufficient funds|exceeds the balance|saldo insuficiente/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

// A MetaMask está numa rede que não é a do site (a cadeia lança "A MetaMask está em outra rede…"): não é falha de internet.
function isNetworkWrong(e: unknown): boolean {
  let x = e as ErrorLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErrorLike | undefined) {
    if (/outra rede/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

export type ErrorCause = 'recusa' | 'saldo' | 'rede-errada' | 'rede' | 'outro';
export const causeError = (e: unknown): ErrorCause => (isRefusal(e) ? 'recusa' : isBalance(e) ? 'saldo' : isNetworkWrong(e) ? 'rede-errada' : isNetwork(e) ? 'rede' : 'outro');

// Nunca devolve o texto cru do erro (vem em inglês da MetaMask/fetch): traduz por tipo.
export function messageError(e: unknown, onPublish = false): string {
  const cause = causeError(e);
  if (onPublish) {
    if (cause === 'recusa') return 'Você recusou o pedido na MetaMask. Nada foi publicado.';
    if (cause === 'saldo') return 'Sua carteira não tem SepoliaETH suficiente para pagar a taxa. Nada foi publicado.';
    if (cause === 'rede-errada') return `A MetaMask está em outra rede. Este site só funciona na ${NETWORK.nome}. Nada foi publicado.`;
    const reason = cause === 'rede' ? 'Não consegui falar com a rede. Tente de novo.' : 'Não deu certo publicar agora.';
    return `${reason} Antes de tentar de novo, confira na MetaMask e no Etherscan se o contrato não foi publicado, para não criar dois.`;
  }
  if (cause === 'recusa') return 'Você recusou o pedido na MetaMask: os demais não foram enviados.';
  const reason = cause === 'saldo' ? 'Sua carteira ficou sem SepoliaETH suficiente para pagar a taxa.' : cause === 'rede-errada' ? `A MetaMask está em outra rede. Este site só funciona na ${NETWORK.nome}.` : cause === 'rede' ? 'Não consegui falar com a rede. Tente de novo.' : 'O envio parou por um erro.';
  return `${reason} Veja a situação de cada carteira na lista abaixo. Quem aparece como "não enviado" não foi enviado; quem aparece como "situação desconhecida" precisa ser conferido no Etherscan antes de tentar de novo.`;
}

// O que o aluno faz agora (texto do "Próximo passo" do Aviso). Saldo tem link do faucet: quem monta é ErroEnvio.
export function nextStep(cause: Exclude<ErrorCause, 'saldo'>, onPublish: boolean): string {
  if (onPublish) {
    if (cause === 'recusa') return 'clique de novo em "Publicar meu contrato" e aceite o pedido na MetaMask.';
    if (cause === 'rede-errada') return `abra a MetaMask, escolha a rede ${NETWORK.nome} e clique de novo em "Publicar meu contrato".`;
    if (cause === 'rede') return 'confira a sua internet, veja no Etherscan se o contrato não foi publicado e só então clique de novo em "Publicar meu contrato".';
    return 'veja no Etherscan se o contrato não foi publicado e só então clique de novo em "Publicar meu contrato".';
  }
  if (cause === 'recusa') return 'clique de novo em "Tentar de novo só os que falharam" e aceite o pedido na MetaMask.';
  if (cause === 'rede-errada') return `abra a MetaMask, escolha a rede ${NETWORK.nome} e clique de novo em "Tentar de novo só os que falharam".`;
  if (cause === 'rede') return 'confira a sua internet e depois clique em "Tentar de novo só os que falharam".';
  return 'olhe a situação de cada carteira na lista abaixo antes de tentar de novo.';
}

// Texto por linha da tabela: a cadeia manda o motivo cru (inglês, nome de erro, URL). Reconhecido vira português com próximo passo;
// o que já está em português passa; o resto vira texto genérico e o cru fica em `cru` (a tela o mostra só dentro de um <details>).
// shortcut: "já está em português" = tem acento ou começa com não/sem/recusado/envio; texto PT sem acento cai no genérico (e o cru fica no details).
const PREFIX_CHAIN = /^(a simulação recusou|não deu para ler o saldo do membro):\s*/i;
const alreadyInPortuguese = (t: string) => { const r = t.replace(PREFIX_CHAIN, ''); return /[áàâãéêíóôõúç]/i.test(r) || /^(não|sem|recusado|envio)\b/i.test(r); };
export function translateRow(error: string): { texto: string; cru?: string } {
  if (/OwnableUnauthorizedAccount/.test(error)) return { texto: 'a carteira conectada não é a dona deste contrato. Próximo passo: conecte a carteira que publicou o contrato e tente de novo.' };
  if (causeError(new Error(error)) === 'saldo') return { texto: 'sem SepoliaETH suficiente para pagar a taxa. Próximo passo: pegue no faucet (veja o aviso acima) e tente de novo.' };
  if (/\breverted\b/i.test(error)) return { texto: 'o contrato recusou sem dizer o motivo. Próximo passo: confira se a carteira conectada é a que publicou o contrato e se o endereço do membro é uma carteira pessoal (MetaMask).' };
  if (alreadyInPortuguese(error)) return { texto: error };
  return { texto: 'o envio para esta carteira falhou. Próximo passo: tente de novo só os que falharam.', cru: error };
}

export interface ScreenError { texto: string; causa: ErrorCause; aoPublicar: boolean; faltaWei?: bigint }

// Monta o erro da tela. No saldo curto pergunta à cadeia quanto falta (se não conseguir, mostra sem o valor).
export async function describeError(e: unknown, onPublish: boolean, estimate: () => Promise<{ faltaWei: bigint }>): Promise<ScreenError> {
  const cause = causeError(e);
  let missingWei: bigint | undefined;
  if (cause === 'saldo') {
    try { missingWei = (await estimate()).faltaWei; } catch { /* sem o valor: o faucet continua no passo */ }
  }
  return { texto: messageError(e, onPublish), causa: cause, aoPublicar: onPublish, faltaWei: missingWei };
}

// Marcador no localStorage (CHAVE_ENVIO): se a aba recarregar no meio do envio, a tela pode ter perdido o estado.
export function saveSubmission(contract: Address, results: IssuanceResult[]): void {
  try {
    localStorage.setItem(KEY_SUBMISSION, JSON.stringify({ contrato: contract, resultados: results }, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));
  } catch { /* sem localStorage: só perde a proteção extra */ }
}

export function readSubmission(contract: Address | undefined): IssuanceResult[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_SUBMISSION) ?? 'null') as { contrato: string; resultados: (Omit<IssuanceResult, 'tokenId'> & { tokenId?: string })[] } | null;
    if (!raw || !contract || !same(raw.contrato, contract)) return [];
    return raw.resultados.map((r) => ({ ...r, tokenId: r.tokenId === undefined ? undefined : BigInt(r.tokenId) }));
  } catch { return []; }
}
