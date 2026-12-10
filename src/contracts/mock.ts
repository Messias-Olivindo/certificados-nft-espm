// Mock de Cadeia para as telas andarem antes do T-02. Dados inventados.
import type { Cadeia, Endereco } from './tipos';
const C = '0x7a3F000000000000000000000000000000009c21' as Endereco;
const D = '0x51bE0000000000000000000000000000000004aa' as Endereco;
const espera = (ms: number) => new Promise(r => setTimeout(r, ms));
export const cadeiaMock: Cadeia = {
  async conectar() { await espera(300); return { conta: D, chainId: 11155111, saldoWei: 50_000_000_000_000_000n }; },
  async estimar() { return { custoWei: 1_000_000_000_000_000n, faltaWei: 0n }; },
  async publicar() { await espera(800); return { contrato: C, txHash: '0xabc' }; },
  async checarContrato() { return { ok: true, reconhecido: true }; },
  validarEnderecos(texto) {
    const linhas = texto.split(/\s+/).filter(Boolean);
    return { validos: linhas.filter(l => /^0x[0-9a-fA-F]{40}$/.test(l)) as Endereco[],
             erros: linhas.map((t, i) => ({ linha: i + 1, texto: t, motivo: 'endereço inválido' })).filter(e => !/^0x[0-9a-fA-F]{40}$/.test(e.texto)) };
  },
  async emitir(_c, membros, _u, aoProgredir) {
    const out = [];
    for (const [i, m] of membros.entries()) { await espera(400); const r = { membro: m, status: 'emitido' as const, tokenId: BigInt(i), txHash: '0xdef' as const }; aoProgredir(r); out.push(r); }
    return out;
  },
  async lerToken(contrato, id) { return { contrato, id, dono: D, tokenURI: 'ipfs://bafyMOCKJSON', locked: true, trava: { reverteu: true, erro: 'CertificadoIntransferivel' } }; },
  async listarTokens(contrato) { return [0n, 1n].map(id => ({ contrato, id, dono: D, tokenURI: 'ipfs://bafyMOCKJSON', locked: true, trava: { reverteu: true, erro: 'CertificadoIntransferivel' } })); },
  async recuperarContratos() { return [C]; },
  async reconhecido() { return true; },
  async verificarSourcify() { return 'verificado'; },
  linkRemix() { return 'https://remix.ethereum.org/#code=MOCK'; },
  linkExplorador(alvo, tipo) { return `https://sepolia.etherscan.io/${tipo}/${alvo}`; },
};
