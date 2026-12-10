import type { Endereco, ResultadoEmissao } from '../../contracts/tipos';

const mesmo = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Junta resultados por membro (o novo substitui o antigo, mantendo a posição).
export function mesclar(base: ResultadoEmissao[], novos: ResultadoEmissao[]): ResultadoEmissao[] {
  const mapa = new Map(base.map((r) => [r.membro.toLowerCase(), r]));
  for (const r of novos) mapa.set(r.membro.toLowerCase(), r);
  return [...mapa.values()];
}

// Regra do CTO: quando `emitir` termina (ou rejeita), quem continua pendente ou nunca foi reportado vira
// falhou/"não enviado". A tela não depende de o laço da cadeia fazer isso.
export function aplicarFalhas(resultados: ResultadoEmissao[], membros: Endereco[]): ResultadoEmissao[] {
  const fechado = mesclar(resultados, []);
  const naoEnviado = (membro: Endereco): ResultadoEmissao => ({ membro, status: 'falhou', erro: 'não enviado' });
  const saida = membros.map((m) => {
    const r = fechado.find((x) => mesmo(x.membro, m));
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

export function mensagemErro(e: unknown, aoPublicar = false): string {
  if (ehRecusa(e)) {
    return aoPublicar
      ? 'Você recusou na MetaMask. Nada foi publicado. Clique em Publicar para tentar de novo.'
      : 'Você recusou na MetaMask: os demais não foram enviados.';
  }
  const msg = (e instanceof Error ? e.message : String(e)).slice(0, 200);
  return aoPublicar
    ? `Não deu certo (${msg}). Antes de tentar de novo, confira na MetaMask e no Etherscan se o contrato não foi publicado, para não criar dois.`
    : `O envio parou por um erro (${msg}). Quem não aparece como "emitido" não foi enviado. Confira no Etherscan antes de tentar de novo.`;
}

// Marcador no localStorage: se a aba recarregar no meio do envio, o assistente pode ter perdido o estado.
const CHAVE_ENVIO = 'espm.envio';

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
