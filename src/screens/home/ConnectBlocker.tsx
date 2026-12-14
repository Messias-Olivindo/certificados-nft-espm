import { NETWORK } from '../../chain/network';
import { Blocker } from '../../ui/Blocker';
import { Button } from '../../ui/Button';
import { useWalletPanel } from '../../ui/walletPanel';

// "Antes, conecte a carteira": a conexão mora só no painel do topo; o botão daqui apenas o abre.
export function ConnectBlocker() {
  const { openPanel } = useWalletPanel();
  return (
    <Blocker
      title="Antes, conecte a carteira"
      text={`Use a MetaMask na rede ${NETWORK.nome}. É uma rede de testes: o dinheiro não vale nada.`}
      action={<Button variant="principal" onClick={openPanel}>Conectar carteira</Button>}
    />
  );
}
