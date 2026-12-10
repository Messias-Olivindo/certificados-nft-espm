import type { Rede } from './contracts/tipos';

// Única entrada de configuração de rede (desenho §5): "pronto para mainnet" = trocar só isto (docs/mainnet.md, T-01).
// REDES_PERMITIDAS tem UMA entrada; qualquer outro chainId = recusa.
// gatewaysIpfs: ordem de tentativa; CORS de cada um NÃO medido (T-03 mede e ajusta a lista).
export const SEPOLIA: Rede = {
  chainId: 11155111,
  nome: 'Sepolia',
  rpcs: ['https://ethereum-sepolia-rpc.publicnode.com'],
  explorador: 'https://sepolia.etherscan.io',
  gatewaysIpfs: ['https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/', 'https://cloudflare-ipfs.com/ipfs/'],
  faucet: 'https://cloud.google.com/application/web3/faucet/ethereum/sepolia',
};

export const REDES_PERMITIDAS: readonly Rede[] = [SEPOLIA];
// QA T-00: comentário de teste
