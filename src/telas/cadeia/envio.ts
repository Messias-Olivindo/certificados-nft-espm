import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';
import { REDE } from '../../cadeia/rede';
import { CHAVE_ENVIO } from './rastros';

export const mesmo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const jaNaBlockchain = (r: ResultadoEmissao) => r.status === 'emitido' || r.status === 'pulado-ja-tem';

// Junta resultados por membro (o novo substitui o antigo, mantendo a posição).
// Quem já está na blockchain (emitido/pulado) NUNCA volta para pendente/falhou: uma 2ª entrega que falha não apaga o que já foi entregue.
// E 'pulado-ja-tem' nunca substitui 'emitido' (que guarda txHash e tokenId): re-entregar não rebaixa o card do início.
export function mesclar(base: ResultadoEmissao[], novos: ResultadoEmissao[]): ResultadoEmissao[] {
  const mapa = new Map(base.map((r) => [r.membro.toLowerCase(), r]));
  for (const r of novos) {
    const antigo = mapa.get(r.membro.toLowerCase());
    if (antigo && jaNaBlockchain(antigo) && (!jaNaBlockchain(r) || antigo.status === 'emitido')) continue;
    mapa.set(r.membro.toLowerCase(), r);
  }
  return [...mapa.values()];
}

// Regra do CTO: quando `emitir` termina (ou rejeita), quem continua pendente ou nunca foi reportado vira
// falhou/"não enviado". A tela não depende de o laço da cadeia fazer isso.
// `pendente` com txHash = a transação pode estar no ar: não dá para dizer "não enviado" (e reemitir duplicaria).
export const SITUACAO_DESCONHECIDA = 'situação desconhecida: confira a transação no Etherscan';
export const ehIncerto = (r: ResultadoEmissao) => r.status === 'falhou' && r.erro === SITUACAO_DESCONHECIDA;

export function aplicarFalhas(resultados: ResultadoEmissao[], membros: Endereco[]): ResultadoEmissao[] {
  const fechado = mesclar(resultados, []);
  const naoEnviado = (membro: Endereco): ResultadoEmissao => ({ membro, status: 'falhou', erro: 'não enviado' });
  const saida = membros.map((m) => {
    const r = fechado.find((x) => mesmo(x.membro, m));
    if (r?.status === 'pendente' && r.txHash) return { ...r, status: 'falhou' as const, erro: SITUACAO_DESCONHECIDA };
    if (r?.status === 'pendente' && r.erro) return { ...r, status: 'falhou' as const }; // motivo vindo da cadeia (ex.: espere a transação pendente)
    return !r || r.status === 'pendente' ? naoEnviado(m) : r;
  });
  return mesclar(fechado, saida);
}

type ErroLike = { code?: unknown; name?: unknown; message?: unknown; cause?: unknown };

// Recusa do usuário na MetaMask (EIP-1193 4001, viem UserRejectedRequestError, ou texto equivalente).
export function ehRecusa(e: unknown): boolean {
  let x = e as ErroLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErroLike | undefined) {
    if (x.code === 4001 || x.code === 'ACTION_REJECTED' || x.name === 'UserRejectedRequestError') return true;
    if (/user (rejected|denied)|rejected the request|recus/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

// Falha de rede/fetch (viem HttpRequestError/TimeoutError, fetch do navegador).
function ehRede(e: unknown): boolean {
  let x = e as ErroLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErroLike | undefined) {
    if (/^(HttpRequestError|TimeoutError|WebSocketRequestError)$/.test(String(x.name ?? ''))) return true;
    if (/fetch|network|timeout|timed out|ECONN|offline/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

// Saldo curto (viem InsufficientFundsError ou texto equivalente da MetaMask).
function ehSaldo(e: unknown): boolean {
  let x = e as ErroLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErroLike | undefined) {
    if (x.name === 'InsufficientFundsError') return true;
    if (/insufficient funds|exceeds the balance|saldo insuficiente/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

// A MetaMask está numa rede que não é a do site (a cadeia lança "A MetaMask está em outra rede…"): não é falha de internet.
function ehRedeErrada(e: unknown): boolean {
  let x = e as ErroLike | undefined;
  for (let i = 0; x && typeof x === 'object' && i < 6; i++, x = x.cause as ErroLike | undefined) {
    if (/outra rede/i.test(String(x.message ?? ''))) return true;
  }
  return false;
}

export type CausaErro = 'recusa' | 'saldo' | 'rede-errada' | 'rede' | 'outro';
export const causaErro = (e: unknown): CausaErro => (ehRecusa(e) ? 'recusa' : ehSaldo(e) ? 'saldo' : ehRedeErrada(e) ? 'rede-errada' : ehRede(e) ? 'rede' : 'outro');

// Nunca devolve o texto cru do erro (vem em inglês da MetaMask/fetch): traduz por tipo.
export function mensagemErro(e: unknown, aoPublicar = false): string {
  const causa = causaErro(e);
  if (aoPublicar) {
    if (causa === 'recusa') return 'Você recusou o pedido na MetaMask. Nada foi publicado.';
    if (causa === 'saldo') return 'Sua carteira não tem SepoliaETH suficiente para pagar a taxa. Nada foi publicado.';
    if (causa === 'rede-errada') return `A MetaMask está em outra rede. Este site só funciona na ${REDE.nome}. Nada foi publicado.`;
    const motivo = causa === 'rede' ? 'Não consegui falar com a rede. Tente de novo.' : 'Não deu certo publicar agora.';
    return `${motivo} Antes de tentar de novo, confira na MetaMask e no Etherscan se o contrato não foi publicado, para não criar dois.`;
  }
  if (causa === 'recusa') return 'Você recusou o pedido na MetaMask: os demais não foram enviados.';
  const motivo = causa === 'saldo' ? 'Sua carteira ficou sem SepoliaETH suficiente para pagar a taxa.' : causa === 'rede-errada' ? `A MetaMask está em outra rede. Este site só funciona na ${REDE.nome}.` : causa === 'rede' ? 'Não consegui falar com a rede. Tente de novo.' : 'O envio parou por um erro.';
  return `${motivo} Veja a situação de cada carteira na lista abaixo. Quem aparece como "não enviado" não foi enviado; quem aparece como "situação desconhecida" precisa ser conferido no Etherscan antes de tentar de novo.`;
}

// O que o aluno faz agora (texto do "Próximo passo" do Aviso). Saldo tem link do faucet: quem monta é ErroEnvio.
export function passoSeguinte(causa: Exclude<CausaErro, 'saldo'>, aoPublicar: boolean): string {
  if (aoPublicar) {
    if (causa === 'recusa') return 'clique de novo em "Publicar meu contrato" e aceite o pedido na MetaMask.';
    if (causa === 'rede-errada') return `abra a MetaMask, escolha a rede ${REDE.nome} e clique de novo em "Publicar meu contrato".`;
    if (causa === 'rede') return 'confira a sua internet, veja no Etherscan se o contrato não foi publicado e só então clique de novo em "Publicar meu contrato".';
    return 'veja no Etherscan se o contrato não foi publicado e só então clique de novo em "Publicar meu contrato".';
  }
  if (causa === 'recusa') return 'clique de novo em "Tentar de novo só os que falharam" e aceite o pedido na MetaMask.';
  if (causa === 'rede-errada') return `abra a MetaMask, escolha a rede ${REDE.nome} e clique de novo em "Tentar de novo só os que falharam".`;
  if (causa === 'rede') return 'confira a sua internet e depois clique em "Tentar de novo só os que falharam".';
  return 'olhe a situação de cada carteira na lista abaixo antes de tentar de novo.';
}

// Texto por linha da tabela: a cadeia manda o motivo cru (inglês, nome de erro, URL). Reconhecido vira português com próximo passo;
// o que já está em português passa; o resto vira texto genérico e o cru fica em `cru` (a tela o mostra só dentro de um <details>).
// shortcut: "já está em português" = tem acento ou começa com não/sem/recusado/envio; texto PT sem acento cai no genérico (e o cru fica no details).
const PREFIXO_CADEIA = /^(a simulação recusou|não deu para ler o saldo do membro):\s*/i;
const jaEmPortugues = (t: string) => { const r = t.replace(PREFIXO_CADEIA, ''); return /[áàâãéêíóôõúç]/i.test(r) || /^(não|sem|recusado|envio)\b/i.test(r); };
export function traduzirLinha(erro: string): { texto: string; cru?: string } {
  if (/OwnableUnauthorizedAccount/.test(erro)) return { texto: 'a carteira conectada não é a dona deste contrato. Próximo passo: conecte a carteira que publicou o contrato e tente de novo.' };
  if (causaErro(new Error(erro)) === 'saldo') return { texto: 'sem SepoliaETH suficiente para pagar a taxa. Próximo passo: pegue no faucet (veja o aviso acima) e tente de novo.' };
  if (/\breverted\b/i.test(erro)) return { texto: 'o contrato recusou sem dizer o motivo. Próximo passo: confira se a carteira conectada é a que publicou o contrato e se o endereço do membro é uma carteira pessoal (MetaMask).' };
  if (jaEmPortugues(erro)) return { texto: erro };
  return { texto: 'o envio para esta carteira falhou. Próximo passo: tente de novo só os que falharam.', cru: erro };
}

export interface ErroTela { texto: string; causa: CausaErro; aoPublicar: boolean; faltaWei?: bigint }

// Monta o erro da tela. No saldo curto pergunta à cadeia quanto falta (se não conseguir, mostra sem o valor).
export async function descreverErro(e: unknown, aoPublicar: boolean, estimar: () => Promise<{ faltaWei: bigint }>): Promise<ErroTela> {
  const causa = causaErro(e);
  let faltaWei: bigint | undefined;
  if (causa === 'saldo') {
    try { faltaWei = (await estimar()).faltaWei; } catch { /* sem o valor: o faucet continua no passo */ }
  }
  return { texto: mensagemErro(e, aoPublicar), causa, aoPublicar, faltaWei };
}

// Marcador no localStorage (CHAVE_ENVIO): se a aba recarregar no meio do envio, a tela pode ter perdido o estado.
export function guardarEnvio(contrato: Endereco, resultados: ResultadoEmissao[]): void {
  try {
    localStorage.setItem(CHAVE_ENVIO, JSON.stringify({ contrato, resultados }, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));
  } catch { /* sem localStorage: só perde a proteção extra */ }
}

export function lerEnvio(contrato: Endereco | undefined): ResultadoEmissao[] {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_ENVIO) ?? 'null') as { contrato: string; resultados: (Omit<ResultadoEmissao, 'tokenId'> & { tokenId?: string })[] } | null;
    if (!bruto || !contrato || !mesmo(bruto.contrato, contrato)) return [];
    return bruto.resultados.map((r) => ({ ...r, tokenId: r.tokenId === undefined ? undefined : BigInt(r.tokenId) }));
  } catch { return []; }
}
