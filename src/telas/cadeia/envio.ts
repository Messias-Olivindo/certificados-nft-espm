import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';
import { CHAVE_ENVIO } from './rastros';

const mesmo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Junta resultados por membro (o novo substitui o antigo, mantendo a posição).
export function mesclar(base: ResultadoEmissao[], novos: ResultadoEmissao[]): ResultadoEmissao[] {
  const mapa = new Map(base.map((r) => [r.membro.toLowerCase(), r]));
  for (const r of novos) mapa.set(r.membro.toLowerCase(), r);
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

// Nunca devolve o texto cru do erro (vem em inglês da MetaMask/fetch): traduz por tipo.
export function mensagemErro(e: unknown, aoPublicar = false): string {
  const causa = ehRecusa(e) ? 'recusa' : ehRede(e) ? 'rede' : 'outro';
  if (aoPublicar) {
    if (causa === 'recusa') return 'Você recusou o pedido na MetaMask. Nada foi publicado. Clique em Publicar para tentar de novo.';
    const motivo = causa === 'rede' ? 'Não consegui falar com a rede. Tente de novo.' : 'Não deu certo publicar agora.';
    return `${motivo} Antes de tentar de novo, confira na MetaMask e no Etherscan se o contrato não foi publicado, para não criar dois.`;
  }
  if (causa === 'recusa') return 'Você recusou o pedido na MetaMask: os demais não foram enviados.';
  const motivo = causa === 'rede' ? 'Não consegui falar com a rede. Tente de novo.' : 'O envio parou por um erro.';
  return `${motivo} Veja a situação de cada carteira na lista abaixo. Quem aparece como "não enviado" não foi enviado; quem aparece como "situação desconhecida" precisa ser conferido no Etherscan antes de tentar de novo.`;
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
