import { useEffect, useSyncExternalStore } from 'react';
import { cadeia } from '../cadeia';
import type { Conexao } from '../contracts/tipos';
import { gravar, lerSessao } from './armazenamento';

type Req = (a: { method: string }) => Promise<unknown>;
type Ouvinte = (...a: unknown[]) => void;
interface Eip1193 { request?: Req; on?: (e: string, f: Ouvinte) => void; removeListener?: (e: string, f: Ouvinte) => void }
const carteira = () => (window as unknown as { ethereum?: Eip1193 }).ethereum;

// ---------- sinal "a carteira mudou" (só em memória; some quando conectar com sucesso) ----------
let mudou = false;
const ouvintesSinal = new Set<() => void>();
function sinalizar(v: boolean) {
  if (mudou === v) return;
  mudou = v;
  ouvintesSinal.forEach((f) => f());
}
const assinarSinal = (cb: () => void) => { ouvintesSinal.add(cb); return () => { ouvintesSinal.delete(cb); }; };
function useCarteiraMudou(): boolean {
  return useSyncExternalStore(assinarSinal, () => mudou, () => mudou);
}
export const usarCarteiraMudou = useCarteiraMudou;
export const limparCarteiraMudou = () => sinalizar(false);

// ---------- reconfirmação ao abrir: só leitura, NUNCA eth_requestAccounts (não abre pop-up) ----------
async function bate(c: Conexao): Promise<boolean> {
  const request = carteira()?.request;
  if (!request) return false;
  try {
    const contas = await request({ method: 'eth_accounts' });
    const rede = await request({ method: 'eth_chainId' });
    return Array.isArray(contas) && typeof contas[0] === 'string' && contas[0].toLowerCase() === c.conta.toLowerCase() &&
      typeof rede === 'string' && Number(rede) === c.chainId;
  } catch {
    return false;
  }
}

const igual = (a: Conexao | undefined, b: Conexao) =>
  !!a && a.conta.toLowerCase() === b.conta.toLowerCase() && a.chainId === b.chainId && a.saldoWei === b.saldoWei;

/** Chamar UMA vez, em App. Reconfirma a conexão gravada e escuta a MetaMask. `ativo=false` (página pública) não toca na carteira. */
function useCarteiraViva(ativo = true): void {
  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    const gravada = lerSessao().conexao;
    if (gravada) {
      void bate(gravada).then((ok) => {
        // corrida: só descarta se a conexão da sessão ainda é a que foi conferida
        if (!vivo || !igual(lerSessao().conexao, gravada)) return;
        if (ok) cadeia.retomar?.(gravada.conta); // sem isso a cadeia não tem a conta depois de recarregar e "Conecte a MetaMask primeiro." sai com o Conectar escondido
        else gravar({ conexao: undefined });
      });
    }

    // Mudança ao vivo: nada da conta/rede antiga pode sobrar. Não reconecta (isso abriria pop-up sem o aluno pedir).
    const aoMudar = (mesma: (c: Conexao) => boolean) => {
      const s = lerSessao();
      if (s.conexao && mesma(s.conexao)) return; // a MetaMask também avisa quando o aluno acaba de conectar: não é mudança
      // sem conexão gravada nada prova que a carteira é outra: a MetaMask também avisa ao desbloquear/trocar para a Sepolia, no meio do Conectar, que já confere o contrato guardado
      if (!s.conexao) return;
      gravar({ conexao: undefined, contrato: undefined, resultados: [] });
      sinalizar(true);
    };
    const contas: Ouvinte = (lista) =>
      aoMudar((c) => Array.isArray(lista) && typeof lista[0] === 'string' && lista[0].toLowerCase() === c.conta.toLowerCase());
    const rede: Ouvinte = (id) => aoMudar((c) => Number(id) === c.chainId);
    const eth = carteira();
    eth?.on?.('accountsChanged', contas);
    eth?.on?.('chainChanged', rede);
    return () => {
      vivo = false;
      eth?.removeListener?.('accountsChanged', contas);
      eth?.removeListener?.('chainChanged', rede);
    };
  }, [ativo]);
}
export const usarCarteiraViva = useCarteiraViva;
