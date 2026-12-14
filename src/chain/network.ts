import type { Network } from '../contracts/types';

// Única entrada de configuração de rede (desenho §5): "pronto para mainnet" = trocar só isto.
// Qualquer outro chainId = recusa.
export const NETWORKS_ALLOWED: Network[] = [
  {
    chainId: 11155111,
    nome: 'Sepolia',
    // Fallback em ordem. CORS medido 10/12 (Origin certificados-espm.vercel.app): os dois com ACAO * e eth_chainId 0xaa36a7.
    // sepolia.drpc.org recusa (plano pago); rpc.sepolia.org 404; tenderly sem resposta.
    rpcs: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://1rpc.io/sepolia'],
    explorador: 'https://sepolia.etherscan.io',
    // medido 10/12 14:43 no runner do GitHub Actions (eventos.md); ipfs.io só como 3º por causa do 429
    gatewaysIpfs: ['https://gateway.pinata.cloud/ipfs/', 'https://4everland.io/ipfs/', 'https://ipfs.io/ipfs/'],
    faucet: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia',
  },
];

export const NETWORK = NETWORKS_ALLOWED[0];
