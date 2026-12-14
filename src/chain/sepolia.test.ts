// @vitest-environment node
// Rodada REAL na Sepolia, manual: SEPOLIA_CHAVE_ARQUIVO=<caminho do arquivo da chave de testnet> npx vitest run src/chain/sepolia.test.ts
// Sem a variável (CI, máquina de outra pessoa) a suíte pula. A chave é lida do arquivo só aqui dentro, nunca impressa.
// A "MetaMask" é um provedor EIP-1193 que assina com a conta local do viem e manda pela REDE (RPC público).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { createPublicClient, createWalletClient, defineChain, fallback, formatEther, hexToBigInt, http, parseEther, type EIP1193Provider, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { Address } from '../contracts/types';
import { createChain, type RealChain } from './chain';
import { NETWORK } from './network';

const FILE = process.env.SEPOLIA_CHAVE_ARQUIVO;
// Caso 7702 (medido 10/12): o 1º membro pedido, 0x70997970C51812dc3A010C7d01b50e0d17dc79C8 (conta pública nº 1 do anvil),
// na Sepolia é conta EIP-7702 (código 0xef0100…, delegado sem onERC721Received), e a simulação do safeMint recusa com
// ERC721InvalidReceiver (red team A2.2). Membro atual: endereço novo de `cast wallet new` (só o endereço; a chave não foi
// guardada), com `cast code` = 0x e nonce 0 na Sepolia em 10/12.
const MEMBER = '0x6e90C5A692766b03278A785BE0da42c3b55bA6f3' as Address;
const URI = 'ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const PISO = parseEther('0.045'); // teto de gasto da rodada: 0,005 de 0,05
const log = (s: string) => process.stdout.write(`[sepolia] ${s}\n`);

describe.skipIf(!FILE)('rodada real na Sepolia (carteira de testnet do time)', () => {
  let c: RealChain;
  let account: Address;

  beforeAll(() => {
    const bruta = readFileSync(FILE!, 'utf8').trim();
    const signer = privateKeyToAccount((bruta.startsWith('0x') ? bruta : `0x${bruta}`) as Hex);
    account = signer.address;
    const chain = defineChain({
      id: NETWORK.chainId, name: NETWORK.nome, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls: { default: { http: NETWORK.rpcs } },
    });
    const transport = fallback(NETWORK.rpcs.map(u => http(u)));
    const pub = createPublicClient({ chain, transport });
    const w = createWalletClient({ account: signer, chain, transport });
    const provider = {
      async request({ method, params }: { method: string; params?: unknown[] }) {
        switch (method) {
          case 'eth_requestAccounts': case 'eth_accounts': return [account];
          case 'eth_chainId': return `0x${NETWORK.chainId.toString(16)}`;
          case 'eth_sendTransaction': {
            const tx = params![0] as { to?: Address; data?: Hex; value?: Hex; gas?: Hex; chainId?: Hex };
            expect(Number(tx.chainId)).toBe(NETWORK.chainId);
            const balance = await pub.getBalance({ address: account });
            if (balance < PISO) throw new Error(`teto: saldo ${formatEther(balance)} abaixo de 0,045 ETH, nada enviado`);
            log(`saldo antes da tx: ${formatEther(balance)} ETH`);
            return w.sendTransaction({
              to: tx.to, data: tx.data, value: tx.value ? hexToBigInt(tx.value) : undefined,
              gas: tx.gas ? hexToBigInt(tx.gas) : undefined, chain,
            });
          }
          default: return pub.request({ method, params } as Parameters<typeof pub.request>[0]);
        }
      },
    } as unknown as EIP1193Provider;
    c = createChain(NETWORK, provider);
  });

  it('publicar → checar → emitir → lerToken → recuperar → Sourcify', async () => {
    const connection = await c.conectar();
    expect(connection.chainId).toBe(11155111);
    log(`conta ${connection.conta} saldo ${formatEther(connection.saldoWei)} ETH`);

    const { contrato: contract, txHash } = await c.publicar();
    log(`contrato ${contract} deploy ${txHash}`);
    await new Promise(r => setTimeout(r, 12_000)); // um bloco: RPC público com vários nós pode atrasar a leitura

    expect(await c.checarContrato(contract)).toEqual({ ok: true, reconhecido: true });
    expect(await c.reconhecido(contract)).toBe(true);

    const [r] = await c.emitir(contract, [MEMBER], URI, x => log(`emissão ${JSON.stringify(x, (_, v) => typeof v === 'bigint' ? v.toString() : v)}`));
    expect(r).toMatchObject({ membro: MEMBER, status: 'emitido', tokenId: 0n });
    log(`mint ${r.txHash}`);
    await new Promise(r => setTimeout(r, 12_000));

    const reader = createChain(NETWORK); // sem provedor: só o RPC público
    expect(await reader.lerToken(contract, 0n)).toEqual({
      contrato: contract, id: 0n, dono: MEMBER, tokenURI: URI, locked: true,
      trava: { reverteu: true, erro: 'CertificadoIntransferivel' },
    });
    expect(await reader.recuperarContratos(account)).toContain(contract);

    const fetchReal = globalThis.fetch;
    globalThis.fetch = async (url, init) => { // só registra o status de cada pedido ao Sourcify (para ver se houve 429)
      const r = await fetchReal(url, init);
      log(`sourcify ${init?.method ?? 'GET'} HTTP ${r.status}`);
      return r;
    };
    let sourcify: string;
    try { sourcify = await c.verificarSourcify(contract); } finally { globalThis.fetch = fetchReal; }
    log(`sourcify ${sourcify} ${c.ultimoErroSourcify() ?? ''} https://repo.sourcify.dev/${NETWORK.chainId}/${contract}`);
    expect(['verificado', 'ja-verificado']).toContain(sourcify);
  }, 600_000);
});
