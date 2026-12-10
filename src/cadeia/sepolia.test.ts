// @vitest-environment node
// Rodada REAL na Sepolia, manual: SEPOLIA_CHAVE_ARQUIVO=<caminho do arquivo da chave de testnet> npx vitest run src/cadeia/sepolia.test.ts
// Sem a variável (CI, máquina de outra pessoa) a suíte pula. A chave é lida do arquivo só aqui dentro, nunca impressa.
// A "MetaMask" é um provedor EIP-1193 que assina com a conta local do viem e manda pela REDE (RPC público).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { createPublicClient, createWalletClient, defineChain, fallback, formatEther, hexToBigInt, http, parseEther, type EIP1193Provider, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { Cadeia, Endereco } from '../contracts/tipos';
import { criarCadeia } from './cadeia';
import { REDE } from './rede';

const ARQUIVO = process.env.SEPOLIA_CHAVE_ARQUIVO;
// Membro pedido pelo líder. Medido 10/12: na Sepolia este endereço é conta EIP-7702 (código 0xef0100…, delegado sem
// onERC721Received), e a simulação do safeMint recusa com ERC721InvalidReceiver (red team A2.2). Troque antes da próxima rodada.
const MEMBRO = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as Endereco; // conta pública nº 1 do anvil
const URI = 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const PISO = parseEther('0.045'); // teto de gasto da rodada: 0,005 de 0,05
const log = (s: string) => process.stdout.write(`[sepolia] ${s}\n`);

describe.skipIf(!ARQUIVO)('rodada real na Sepolia (carteira de testnet do time)', () => {
  let c: Cadeia;
  let conta: Endereco;

  beforeAll(() => {
    const bruta = readFileSync(ARQUIVO!, 'utf8').trim();
    const signer = privateKeyToAccount((bruta.startsWith('0x') ? bruta : `0x${bruta}`) as Hex);
    conta = signer.address;
    const chain = defineChain({
      id: REDE.chainId, name: REDE.nome, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: { default: { http: REDE.rpcs } },
    });
    const transport = fallback(REDE.rpcs.map(u => http(u)));
    const pub = createPublicClient({ chain, transport });
    const w = createWalletClient({ account: signer, chain, transport });
    const provedor = {
      async request({ method, params }: { method: string; params?: unknown[] }) {
        switch (method) {
          case 'eth_requestAccounts': case 'eth_accounts': return [conta];
          case 'eth_chainId': return `0x${REDE.chainId.toString(16)}`;
          case 'eth_sendTransaction': {
            const tx = params![0] as { to?: Endereco; data?: Hex; value?: Hex; gas?: Hex; chainId?: Hex };
            expect(Number(tx.chainId)).toBe(REDE.chainId);
            const saldo = await pub.getBalance({ address: conta });
            if (saldo < PISO) throw new Error(`teto: saldo ${formatEther(saldo)} abaixo de 0,045 ETH, nada enviado`);
            log(`saldo antes da tx: ${formatEther(saldo)} ETH`);
            return w.sendTransaction({
              to: tx.to, data: tx.data, value: tx.value ? hexToBigInt(tx.value) : undefined,
              gas: tx.gas ? hexToBigInt(tx.gas) : undefined, chain,
            });
          }
          default: return pub.request({ method, params } as Parameters<typeof pub.request>[0]);
        }
      },
    } as unknown as EIP1193Provider;
    c = criarCadeia(REDE, provedor);
  });

  it('publicar → checar → emitir → lerToken → recuperar → Sourcify', async () => {
    const conexao = await c.conectar();
    expect(conexao.chainId).toBe(11155111);
    log(`conta ${conexao.conta} saldo ${formatEther(conexao.saldoWei)} ETH`);

    const { contrato, txHash } = await c.publicar();
    log(`contrato ${contrato} deploy ${txHash}`);
    await new Promise(r => setTimeout(r, 12_000)); // um bloco: RPC público com vários nós pode atrasar a leitura

    expect(await c.checarContrato(contrato)).toEqual({ ok: true, reconhecido: true });
    expect(await c.reconhecido(contrato)).toBe(true);

    const [r] = await c.emitir(contrato, [MEMBRO], URI, x => log(`emissão ${JSON.stringify(x, (_, v) => typeof v === 'bigint' ? v.toString() : v)}`));
    expect(r).toMatchObject({ membro: MEMBRO, status: 'emitido', tokenId: 0n });
    log(`mint ${r.txHash}`);
    await new Promise(r => setTimeout(r, 12_000));

    const leitor = criarCadeia(REDE); // sem provedor: só o RPC público
    expect(await leitor.lerToken(contrato, 0n)).toEqual({
      contrato, id: 0n, dono: MEMBRO, tokenURI: URI, locked: true,
      trava: { reverteu: true, erro: 'CertificadoIntransferivel' },
    });
    expect(await leitor.recuperarContratos(conta)).toContain(contrato);

    const sourcify = await c.verificarSourcify(contrato);
    log(`sourcify ${sourcify} https://repo.sourcify.dev/${REDE.chainId}/${contrato}`);
    expect(['verificado', 'ja-verificado']).toContain(sourcify);
  }, 600_000);
});
