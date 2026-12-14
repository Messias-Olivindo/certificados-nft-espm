import { useEffect, useSyncExternalStore } from 'react';
import { chain } from '../chain';
import type { Connection } from '../contracts/types';
import { save, readSession } from './storage';

type Req = (a: { method: string }) => Promise<unknown>;
type Listener = (...a: unknown[]) => void;
interface Eip1193 { request?: Req; on?: (e: string, f: Listener) => void; removeListener?: (e: string, f: Listener) => void }
const wallet = () => (window as unknown as { ethereum?: Eip1193 }).ethereum;

// ---------- sinal "a carteira mudou" (só em memória; some quando conectar com sucesso) ----------
let changed = false;
const listenersSignal = new Set<() => void>();
function flag(v: boolean) {
  if (changed === v) return;
  changed = v;
  listenersSignal.forEach((f) => f());
}
const signSignal = (cb: () => void) => { listenersSignal.add(cb); return () => { listenersSignal.delete(cb); }; };
export function useWalletChanged(): boolean {
  return useSyncExternalStore(signSignal, () => changed, () => changed);
}
export const clearWalletChanged = () => flag(false);

// ---------- reconfirmação ao abrir: só leitura, NUNCA eth_requestAccounts (não abre pop-up) ----------
async function matches(c: Connection): Promise<boolean> {
  const request = wallet()?.request;
  if (!request) return false;
  try {
    const accounts = await request({ method: 'eth_accounts' });
    const network = await request({ method: 'eth_chainId' });
    return Array.isArray(accounts) && typeof accounts[0] === 'string' && accounts[0].toLowerCase() === c.conta.toLowerCase() &&
      typeof network === 'string' && Number(network) === c.chainId;
  } catch {
    return false;
  }
}

const equal = (a: Connection | undefined, b: Connection) =>
  !!a && a.conta.toLowerCase() === b.conta.toLowerCase() && a.chainId === b.chainId && a.saldoWei === b.saldoWei;

/** Chamar UMA vez, em App. Reconfirma a conexão gravada e escuta a MetaMask. `ativo=false` (página pública) não toca na carteira. */
export function useWalletLive(active = true): void {
  useEffect(() => {
    if (!active) return;
    let live = true;
    const saved = readSession().conexao;
    if (saved) {
      void matches(saved).then((ok) => {
        // corrida: só descarta se a conexão da sessão ainda é a que foi conferida
        if (!live || !equal(readSession().conexao, saved)) return;
        if (ok) chain.retomar?.(saved.conta); // sem isso a cadeia não tem a conta depois de recarregar e "Conecte a MetaMask primeiro." sai com o Conectar escondido
        else save({ conexao: undefined });
      });
    }

    // Mudança ao vivo: nada da conta/rede antiga pode sobrar. Não reconecta (isso abriria pop-up sem o aluno pedir).
    const onChange = (same: (c: Connection) => boolean) => {
      const s = readSession();
      if (s.conexao && same(s.conexao)) return; // a MetaMask também avisa quando o aluno acaba de conectar: não é mudança
      // sem conexão gravada nada prova que a carteira é outra: a MetaMask também avisa ao desbloquear/trocar para a Sepolia, no meio do Conectar, que já confere o contrato guardado
      if (!s.conexao) return;
      save({ conexao: undefined, contrato: undefined, resultados: [] });
      flag(true);
    };
    const accounts: Listener = (list) =>
      onChange((c) => Array.isArray(list) && typeof list[0] === 'string' && list[0].toLowerCase() === c.conta.toLowerCase());
    const network: Listener = (id) => onChange((c) => Number(id) === c.chainId);
    const eth = wallet();
    eth?.on?.('accountsChanged', accounts);
    eth?.on?.('chainChanged', network);
    return () => {
      live = false;
      eth?.removeListener?.('accountsChanged', accounts);
      eth?.removeListener?.('chainChanged', network);
    };
  }, [active]);
}
