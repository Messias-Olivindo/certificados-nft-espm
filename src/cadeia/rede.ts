import type { Rede } from '../contracts/tipos';

// Única entrada de configuração de rede (desenho §5): "pronto para mainnet" = trocar só isto.
// Stub do T-00; o T-02 completa (gatewaysIpfs entra com o CORS medido). Qualquer outro chainId = recusa.
export const REDES_PERMITIDAS: Rede[] = [
  {
    chainId: 11155111,
    nome: 'Sepolia',
    rpcs: ['https://ethereum-sepolia-rpc.publicnode.com'],
    explorador: 'https://sepolia.etherscan.io',
    gatewaysIpfs: [],
    faucet: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia',
  },
];

export const REDE = REDES_PERMITIDAS[0];
