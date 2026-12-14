import { createContext, useContext } from 'react';

// Estado compartilhado do painel da carteira (topo da casca). Cartões e o Connect abrem o painel por aqui, nunca pelo DOM.
export interface WalletPanel {
  open: boolean;
  openPanel: () => void;
  closePanel: () => void;
  holdPanel: (on: boolean) => void; // com uma pergunta pendente (P1-4) o painel não fecha: ela não pode ficar escondida
}

// Sem casca (testes de uma tela só, página pública) os gestos são no-op e o painel está fechado.
const none: WalletPanel = { open: false, openPanel: () => {}, closePanel: () => {}, holdPanel: () => {} };
export const WalletPanelContext = createContext<WalletPanel>(none);
export const useWalletPanel = () => useContext(WalletPanelContext);
