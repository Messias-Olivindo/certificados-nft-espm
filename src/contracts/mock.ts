// Mock de Cadeia para as telas andarem antes do T-02. Dados inventados.
import type { Chain, Address } from './types';
const C = '0x7a3F000000000000000000000000000000009c21' as Address;
const D = '0x51bE0000000000000000000000000000000004aa' as Address;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export const mockChain: Chain = {
  async conectar() { await wait(300); return { conta: D, chainId: 11155111, saldoWei: 50_000_000_000_000_000n }; },
  async estimar() { return { custoWei: 1_000_000_000_000_000n, faltaWei: 0n }; },
  async publicar() { await wait(800); return { contrato: C, txHash: '0xabc' }; },
  async checarContrato() { return { ok: true, reconhecido: true }; },
  validarEnderecos(text) {
    const rows = text.split(/\s+/).filter(Boolean);
    return { validos: rows.filter(l => /^0x[0-9a-fA-F]{40}$/.test(l)) as Address[],
             erros: rows.map((t, i) => ({ linha: i + 1, texto: t, motivo: 'endereço inválido' })).filter(e => !/^0x[0-9a-fA-F]{40}$/.test(e.texto)) };
  },
  async emitir(_c, members, _u, onProgress) {
    const out = [];
    for (const [i, m] of members.entries()) { await wait(400); const r = { membro: m, status: 'emitido' as const, tokenId: BigInt(i), txHash: '0xdef' as const }; onProgress(r); out.push(r); }
    return out;
  },
  async lerToken(contract, id) { return { contrato: contract, id, dono: D, tokenURI: 'ipfs://bafyMOCKJSON', locked: true, trava: { reverteu: true, erro: 'CertificadoIntransferivel' } }; },
  async listarTokens(contract) { return [0n, 1n].map(id => ({ contrato: contract, id, dono: D, tokenURI: 'ipfs://bafyMOCKJSON', locked: true, trava: { reverteu: true, erro: 'CertificadoIntransferivel' } })); },
  async recuperarContratos() { return [C]; },
  async reconhecido() { return true; },
  async verificarSourcify() { return 'verificado'; },
  linkRemix() { return 'https://remix.ethereum.org/#code=MOCK'; },
  linkExplorador(target, type) { return `https://sepolia.etherscan.io/${type}/${target}`; },
};
