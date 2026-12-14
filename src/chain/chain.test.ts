// @vitest-environment node
// Contra anvil local (porta livre, derrubado no fim). MetaMask simulada: provedor EIP-1193 que repassa ao anvil,
// com as contas públicas do anvil destravadas (nenhuma chave em arquivo).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPublicClient, custom, getAddress, toHex, type EIP1193Provider } from 'viem';
import type { Chain, Address, Hash, Network, IssuanceResult } from '../contracts/types';
import { deployedBytecode } from './artifact/certificate.json';
import osaka from './fixtures/runtime-osaka.json';
import { GAS_PER_ISSUANCE, MSG_PENDING, MSG_REFUSED, MSG_WITHOUT_TRANSFER, createChain } from './chain';
import { NETWORK } from './network';
import { ABI } from './reference';

const hasAnvil = spawnSync('anvil', ['--version']).status === 0;
if (!hasAnvil) process.stderr.write('[cadeia.test] anvil não está no PATH: suíte pulada (o CI ainda não tem Foundry; pedido ao DevOps).\n');

// Contrato falso: declara tudo (devolve 1 para qualquer chamada, inclusive supportsInterface(0xb45a3c0e)),
// e transferFrom reverte com um erro que não está no ABI (seletor 0xdeadbeef).
const FAKE_RUNTIME = '60003560e01c' + '6323b872dd14' + '601957' + '600160005260206000f3' + '5b' + '63deadbeef60e01b' + '600052' + '60046000fd';
const L = (FAKE_RUNTIME.length / 2).toString(16).padStart(2, '0');
const FAKE_CREATION = `0x60${L}600c60003960${L}6000f3${FAKE_RUNTIME}`; // CODECOPY do runtime e RETURN

async function portaLivre(): Promise<number> {
  return new Promise(ok => {
    const s = createServer().listen(0, () => { const p = (s.address() as { port: number }).port; s.close(() => ok(p)); });
  });
}

async function rpc(url: string, method: string, params: unknown[] = []): Promise<unknown> {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json() as { result?: unknown; error?: { code: number; message: string; data?: unknown } };
  if (j.error) throw Object.assign(new Error(j.error.message), j.error);
  return j.result;
}

// o anvil pode devolver o hash antes de minerar: o recibo vem null por um instante (instável no CI)
async function receipt<T>(url: string, hash: Hash): Promise<T> {
  for (let i = 0; i < 200; i++) {
    const r = await rpc(url, 'eth_getTransactionReceipt', [hash]);
    if (r) return r as T;
    await new Promise(ok => setTimeout(ok, 50));
  }
  throw new Error(`recibo de ${hash} não apareceu em 10 s`);
}

async function startAnvil(chainId: number): Promise<{ url: string; proc: ChildProcess }> {
  const porta = await portaLivre();
  // osaka = o hardfork da Sepolia; o padrão do anvil 1.10 é um futuro, com gás de estado ~7x maior
  const proc = spawn('anvil', ['--port', String(porta), '--chain-id', String(chainId), '--hardfork', 'osaka', '--silent'], { stdio: 'ignore' });
  const url = `http://127.0.0.1:${porta}`;
  for (let i = 0; i < 100; i++) {
    try { await rpc(url, 'eth_chainId'); return { url, proc }; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  proc.kill();
  throw new Error('anvil não subiu');
}

interface WalletOptions { chainIdInicial?: number; recusarTroca?: boolean; naoConhece?: boolean; recusarEnvio?: (n: number) => boolean }

function walletFake(url: string, account: Address, chainIdNetwork: number, o: WalletOptions = {}) {
  let chainId = o.chainIdInicial ?? chainIdNetwork;
  const submissions: Record<string, unknown>[] = [];
  const calls: string[] = [];
  const error = (code: number, message: string) => Object.assign(new Error(message), { code });
  const provider = {
    async request({ method, params }: { method: string; params?: unknown[] }) {
      calls.push(method);
      switch (method) {
        case 'eth_requestAccounts': case 'eth_accounts': return [account];
        case 'eth_chainId': return toHex(chainId);
        case 'wallet_switchEthereumChain':
          if (o.recusarTroca) throw error(4001, 'User rejected the request.');
          if (o.naoConhece) throw error(4902, 'Unrecognized chain ID');
          chainId = Number((params![0] as { chainId: string }).chainId);
          return null;
        case 'wallet_addEthereumChain':
          chainId = Number((params![0] as { chainId: string }).chainId);
          return null;
        case 'eth_sendTransaction': {
          submissions.push(params![0] as Record<string, unknown>);
          if (o.recusarEnvio?.(submissions.length)) throw error(4001, 'MetaMask Tx Signature: User denied transaction signature.');
          return rpc(url, method, params);
        }
        default: return rpc(url, method, params ?? []);
      }
    },
  } as unknown as EIP1193Provider;
  return { provedor: provider, envios: submissions, chamadas: calls };
}

const nonce = async (url: string, a: Address) => Number(await rpc(url, 'eth_getTransactionCount', [a, 'latest']));

describe.skipIf(!hasAnvil)('cadeia contra anvil (chainId 11155111)', () => {
  let url: string;
  let proc: ChildProcess;
  let network: Network;
  let accounts: Address[];
  let owner: Address;
  let wallet: ReturnType<typeof walletFake>;
  let c: Chain;
  let contract: Address;
  let txPublish: Hash;
  let fake: Address;
  const URI = 'ipfs://bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy';

  beforeAll(async () => {
    ({ url, proc } = await startAnvil(11155111));
    const dead = `http://127.0.0.1:${await portaLivre()}`;
    // mesma entrada da Sepolia, só com os RPCs trocados; o primeiro está fora do ar (prova o fallback em ordem)
    network = { ...NETWORK, rpcs: [dead, url] };
    accounts = ((await rpc(url, 'eth_accounts')) as string[]).map(a => getAddress(a));
    owner = accounts[0];
    wallet = walletFake(url, owner, network.chainId);
    c = createChain(network, wallet.provedor);
    await c.conectar();
  }, 30_000);
  afterAll(() => { proc?.kill(); });

  it('a. publicar: dono = conta, reconhecido; tx com chainId explícito', async () => {
    const r = await c.publicar();
    contract = r.contrato;
    txPublish = r.txHash;
    expect(txPublish).toMatch(/^0x[0-9a-f]{64}$/);
    expect(getAddress(`0x${(await rpc(url, 'eth_call', [{ to: contract, data: '0x8da5cb5b' }, 'latest']) as string).slice(-40)}`)).toBe(owner);
    expect(await c.reconhecido(contract)).toBe(true);
    for (const e of wallet.envios) expect(e.chainId).toBe(toHex(11155111));
  });

  it('a. contrato qualquer que declara supportsInterface(0xb45a3c0e) = não reconhecido', async () => {
    const hash = await rpc(url, 'eth_sendTransaction', [{ from: accounts[5], data: FAKE_CREATION }]) as Hash;
    fake = getAddress((await receipt<{ contractAddress: Address }>(url, hash)).contractAddress);
    const declares = await rpc(url, 'eth_call', [{ to: fake, data: '0x01ffc9a7b45a3c0e' + '0'.repeat(56) }, 'latest']) as string;
    expect(BigInt(declares)).toBe(1n);
    expect(await c.reconhecido(fake)).toBe(false);
  });

  it('a. runtime osaka (fixture) posto com anvil_setCode = reconhecido; referência + 200 bytes + 0x00c8 = não', async () => {
    const a = getAddress('0x00000000000000000000000000000000000a5a4a');
    await rpc(url, 'anvil_setCode', [a, osaka.deployedBytecodeOsaka]);
    expect(await c.reconhecido(a)).toBe(true);
    const b = getAddress('0x00000000000000000000000000000000000c8c8c');
    await rpc(url, 'anvil_setCode', [b, deployedBytecode + 'ab'.repeat(200) + '00c8']);
    expect(await c.reconhecido(b)).toBe(false);
    expect(await c.reconhecido(getAddress('0x00000000000000000000000000000000000e0e0e'))).toBe(false); // sem código
  });

  it('b. checarContrato: ok para o publicado; não ok com motivo quando a conta não é a dona ou o contrato é falso', async () => {
    expect(await c.checarContrato(contract)).toEqual({ ok: true, reconhecido: true });
    const other = createChain(network, walletFake(url, accounts[1], network.chainId).provedor);
    await other.conectar();
    const r = await other.checarContrato(contract);
    expect(r.ok).toBe(false);
    expect(r.reconhecido).toBe(true);
    expect(r.motivo).toMatch(/não é a dona deste contrato/);
    const f = await c.checarContrato(fake);
    expect(f).toMatchObject({ ok: false, reconhecido: false });
    expect(f.motivo).toMatch(/não é a dona/);
  });

  it('c. emitir: repetido não gera 2ª tx, quem já tem é pulado, tokenId vem do recibo (o primeiro é 0)', async () => {
    const [a, b] = [accounts[2], accounts[3]];
    const first = await c.emitir(contract, [b], URI, () => undefined);
    expect(first).toMatchObject([{ membro: b, status: 'emitido', tokenId: 0n }]);

    const antes = await nonce(url, owner);
    const progress: IssuanceResult[] = [];
    const r = await c.emitir(contract, [a, a.toLowerCase() as Address, b], URI, x => progress.push(x));
    expect(await nonce(url, owner)).toBe(antes + 1);
    expect(r).toHaveLength(3); // um resultado por entrada (T02-17)
    expect(r[0]).toMatchObject({ membro: a, status: 'emitido', tokenId: 1n });
    expect(r[1]).toEqual({ membro: a, status: 'pulado-ja-tem' });
    expect(r[2]).toEqual({ membro: b, status: 'pulado-ja-tem' });
    expect(progress).toEqual(r);
    const { gasUsed } = await receipt<{ gasUsed: string }>(url, r[0].txHash as Hash);
    expect(BigInt(gasUsed)).toBeLessThan(GAS_PER_ISSUANCE); // gás fixo do estimar cobre uma emissão real
    for (const e of wallet.envios) expect(e.chainId).toBe(toHex(11155111));
  });

  it('d. simulação falha → falhou e a lista segue; recusa 4001 no 2º envio → para, restantes falhou', async () => {
    // o próprio contrato como membro: não recebe NFT (red team A2.1)
    const segue = await c.emitir(contract, [contract, accounts[4]], URI, () => undefined);
    expect(segue[0]).toMatchObject({ membro: contract, status: 'falhou' });
    expect(segue[0].erro).toBe('a simulação recusou: este endereço não aceita certificados (é um contrato ou conta especial)');
    expect(segue[1]).toMatchObject({ membro: accounts[4], status: 'emitido', tokenId: 2n });

    const refusal = walletFake(url, owner, network.chainId, { recusarEnvio: n => n === 2 });
    const cr = createChain(network, refusal.provedor);
    await cr.conectar();
    const antes = await nonce(url, owner);
    const r = await cr.emitir(contract, [accounts[6], accounts[7], accounts[8]], URI, () => undefined);
    expect(await nonce(url, owner)).toBe(antes + 1);
    expect(r.map(x => x.status)).toEqual(['emitido', 'falhou', 'falhou']);
    expect(r[1].erro).toBe(MSG_REFUSED);
    expect(r[2].erro).toBe('não enviado: recusado na MetaMask');
    expect(refusal.envios).toHaveLength(2); // o 3º nem foi pedido à MetaMask
  });

  it('c. transação pendente na conta (recarregou a página) → nada é enviado, pendente para quem não tem', async () => {
    await rpc(url, 'evm_setAutomine', [false]);
    try {
      await rpc(url, 'eth_sendTransaction', [{ from: owner, to: owner, value: '0x0' }]);
      const submissions = wallet.envios.length;
      const r = await c.emitir(contract, [accounts[9], accounts[3]], URI, () => undefined);
      expect(r).toEqual([
        { membro: accounts[9], status: 'pendente', erro: MSG_PENDING },
        { membro: accounts[3], status: 'pulado-ja-tem' },
      ]);
      expect(wallet.envios.length).toBe(submissions);
    } finally {
      await rpc(url, 'evm_mine');
      await rpc(url, 'evm_setAutomine', [true]);
    }
  });

  it('e. lerToken e listarTokens sem MetaMask: dono, uri, locked, trava com o nome do erro', async () => {
    const reader = createChain(network); // sem provedor e sem window.ethereum
    const t = await reader.lerToken(contract, 0n);
    expect(t).toEqual({
      contrato: contract, id: 0n, dono: accounts[3], tokenURI: URI, locked: true,
      trava: { reverteu: true, erro: 'CertificadoIntransferivel' },
    });
    expect(await reader.lerToken(contract, 99n)).toBeNull();
    const all = await reader.listarTokens(contract);
    expect(all.map(x => x.id)).toEqual([0n, 1n, 2n, 3n]);
    expect(all.map(x => x.dono)).toEqual([accounts[3], accounts[2], accounts[4], accounts[6]]);
    // contrato falso: erro fora do ABI sai pelo seletor
    expect((await reader.lerToken(fake, 0n))?.trava).toEqual({ reverteu: true, erro: '0xdeadbeef' });
  });

  it('f. recuperarContratos acha o contrato publicado (e não o falso)', async () => {
    expect(await createChain(network).recuperarContratos(owner)).toEqual([contract]);
    expect(await createChain(network).recuperarContratos(accounts[5])).toEqual([]);
  });

  it('estimar: publicar pelo estimateGas, emitir pelo gás fixo; faltaWei 0 com saldo', async () => {
    const p = await c.estimar('publicar');
    expect(p.custoWei).toBeGreaterThan(0n);
    expect(p.faltaWei).toBe(0n);
    const e = await c.estimar({ emitir: 3 });
    expect(e.custoWei % (GAS_PER_ISSUANCE * 3n)).toBe(0n);
  });

  it('g. conectar: carteira em outra rede e troca recusada → erro legível; 4902 → adiciona a rede', async () => {
    const refusal = createChain(network, walletFake(url, owner, network.chainId, { chainIdInicial: 1, recusarTroca: true }).provedor);
    await expect(refusal.conectar()).rejects.toThrow('A MetaMask está em outra rede. Este site só funciona na Sepolia');
    const nova = walletFake(url, owner, network.chainId, { chainIdInicial: 1, naoConhece: true });
    expect((await createChain(network, nova.provedor).conectar()).chainId).toBe(11155111);
    expect(nova.chamadas).toContain('wallet_addEthereumChain');
    await expect(createChain(network).conectar()).rejects.toThrow('Não achei a MetaMask');
  });
});

describe.skipIf(!hasAnvil)('f. mesma camada com OUTRA entrada de rede (anvil 31337)', () => {
  let url: string;
  let proc: ChildProcess;
  beforeAll(async () => { ({ url, proc } = await startAnvil(31337)); }, 30_000);
  afterAll(() => { proc?.kill(); });

  it('publicar + emitir + lerToken + recuperarContratos só trocando a entrada', async () => {
    const network: Network = { chainId: 31337, nome: 'Anvil', rpcs: [url], explorador: 'http://explorador.local/', gatewaysIpfs: [], faucet: '' };
    const accounts = ((await rpc(url, 'eth_accounts')) as string[]).map(a => getAddress(a));
    const wallet = walletFake(url, accounts[0], 31337);
    const c = createChain(network, wallet.provedor);
    expect((await c.conectar()).chainId).toBe(31337);
    const { contrato: contract } = await c.publicar();
    const [r] = await c.emitir(contract, [accounts[1]], 'ipfs://x', () => undefined);
    expect(r).toMatchObject({ status: 'emitido', tokenId: 0n });
    expect(await createChain(network).lerToken(contract, 0n)).toMatchObject({ dono: accounts[1], locked: true, trava: { reverteu: true } });
    expect(await createChain(network).recuperarContratos(accounts[0])).toEqual([contract]);
    expect(c.linkExplorador(contract, 'address')).toBe(`http://explorador.local/address/${contract}`);
    for (const e of wallet.envios) expect(e.chainId).toBe(toHex(31337));
    // a carteira na Sepolia é recusada por esta entrada
    await expect(createChain(network, walletFake(url, accounts[0], 31337, { chainIdInicial: 11155111, recusarTroca: true }).provedor).conectar())
      .rejects.toThrow('só funciona na Anvil');
  });
});

describe.skipIf(!hasAnvil)('volta 2: substituída na MetaMask, duas abas, repetido no relato (anvil próprio)', () => {
  let url: string;
  let proc: ChildProcess;
  let network: Network;
  let accounts: Address[];
  let contract: Address;
  let wallet: ReturnType<typeof walletFake>;
  const balance = async (m: Address) =>
    BigInt(await rpc(url, 'eth_call', [{ to: contract, data: `0x70a08231${m.slice(2).toLowerCase().padStart(64, '0')}` }, 'latest']) as string);
  const nova = async () => { const x = createChain(network, wallet.provedor); await x.conectar(); return x; };

  beforeAll(async () => {
    ({ url, proc } = await startAnvil(11155111));
    network = { ...NETWORK, rpcs: [url] };
    accounts = ((await rpc(url, 'eth_accounts')) as string[]).map(a => getAddress(a));
    wallet = walletFake(url, accounts[0], network.chainId);
    ({ contrato: contract } = await (await nova()).publicar());
  }, 30_000);
  afterAll(() => { proc?.kill(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('D1. tx cancelada na MetaMask (substituta de 0 ETH, mesma nonce) → falhou com o hash minerado; a lista segue', async () => {
    const [m1, m2] = [accounts[1], accounts[2]];
    const fetchReal = globalThis.fetch;
    let original: Hash | undefined;
    let substitute: Hash | undefined;
    let swapped = false;
    // "Cancelar" da MetaMask: a safeMint fica no mempool; quando o viem a vê pendente, entra uma de 0 ETH para si
    // mesma com a mesma nonce e gás maior, e só ela é minerada.
    vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
      const resp = await fetchReal(u, init);
      if (original && !swapped && String(init?.body).includes('eth_getTransactionByHash') && String(init?.body).includes(original)) {
        swapped = true;
        const tx = await rpc(url, 'eth_getTransactionByHash', [original]) as { nonce: string; maxFeePerGas: string; maxPriorityFeePerGas: string };
        substitute = await rpc(url, 'eth_sendTransaction', [{
          from: accounts[0], to: accounts[0], value: '0x0', nonce: tx.nonce,
          maxFeePerGas: toHex(BigInt(tx.maxFeePerGas) * 2n), maxPriorityFeePerGas: toHex(BigInt(tx.maxPriorityFeePerGas) * 2n),
        }]) as Hash;
        await rpc(url, 'evm_mine');
        await rpc(url, 'evm_setAutomine', [true]);
      }
      return resp;
    });
    const submissions = wallet.envios.length;
    const providerOriginal = wallet.provedor.request.bind(wallet.provedor);
    const spy = {
      async request(a: { method: string; params?: unknown[] }) {
        if (a.method === 'eth_sendTransaction' && !original) {
          await rpc(url, 'evm_setAutomine', [false]);
          original = await providerOriginal(a as never) as Hash;
          return original;
        }
        return providerOriginal(a as never);
      },
    } as unknown as EIP1193Provider;
    const cc = createChain(network, spy);
    await cc.conectar();
    const r = await cc.emitir(contract, [m1, m2], 'ipfs://x', () => undefined);
    expect(substitute).toBeDefined();
    expect(substitute).not.toBe(original);
    expect(r[0]).toEqual({ membro: m1, status: 'falhou', txHash: substitute, erro: MSG_WITHOUT_TRANSFER });
    expect(r[1]).toMatchObject({ membro: m2, status: 'emitido', tokenId: 0n });
    expect(wallet.envios.length - submissions).toBe(2);
    // pela fila (o nó da carteira): m1 ficou sem certificado
    const queue = createPublicClient({ transport: custom(spy) });
    expect(await queue.readContract({ address: contract, abi: ABI, functionName: 'balanceOf', args: [m1] })).toBe(0n);
    expect(await balance(m2)).toBe(1n);
  });

  it('D2. duas abas emitindo o mesmo membro ao mesmo tempo (navigator.locks simulado) → 1 emitido, 1 pulado-ja-tem, 1 envio', async () => {
    let queue: Promise<unknown> = Promise.resolve();
    const requests: string[] = [];
    const locks = {
      request: (name: string, f: () => Promise<unknown>) => {
        requests.push(name);
        const time = queue.then(f);
        queue = time.catch(() => undefined);
        return time;
      },
    };
    vi.stubGlobal('navigator', { locks });
    const [tabA, tabB] = [await nova(), await nova()];
    const submissions = wallet.envios.length;
    const m = accounts[3];
    const [ra, rb] = await Promise.all([
      tabA.emitir(contract, [m], 'ipfs://x', () => undefined),
      tabB.emitir(contract, [m], 'ipfs://x', () => undefined),
    ]);
    expect(requests).toEqual(['espm-emitir', 'espm-emitir']);
    expect([ra[0].status, rb[0].status].sort()).toEqual(['emitido', 'pulado-ja-tem']);
    expect(wallet.envios.length - submissions).toBe(1);
    expect(await balance(m)).toBe(1n);
  });

  it('T02-38. checarContrato com bytecode de lixo (0xfe, opcode inválido) → ok:false com motivo, sem exceção', async () => {
    const c = await nova();
    for (const [i, code] of ['0xfe', '0x5b5b00fe', '0x6000ff'].entries()) {
      const junk = getAddress(`0x00000000000000000000000000000000000f${i}f${i}f`);
      await rpc(url, 'anvil_setCode', [junk, code]);
      const r = await c.checarContrato(junk);
      expect(r).toMatchObject({ ok: false, reconhecido: false });
      expect(r.motivo).toMatch(/não tem a função owner\(\)/);
    }
  });

  it('T02-17. [A, B, A, C] com C já tendo certificado → 4 resultados na ordem, 4 progressos, 2 transações', async () => {
    const [a, b, cc] = [accounts[4], accounts[5], accounts[6]];
    const c = await nova();
    await c.emitir(contract, [cc], 'ipfs://x', () => undefined);
    const submissions = wallet.envios.length;
    const progress: IssuanceResult[] = [];
    const r = await c.emitir(contract, [a, b, a, cc], 'ipfs://x', x => progress.push(x));
    expect(r.map(x => [x.membro, x.status])).toEqual([
      [a, 'emitido'], [b, 'emitido'], [a, 'pulado-ja-tem'], [cc, 'pulado-ja-tem'],
    ]);
    expect(progress).toEqual(r);
    expect(wallet.envios.length - submissions).toBe(2);
  });
});
