// @vitest-environment node
// Contra anvil local (porta livre, derrubado no fim). MetaMask simulada: provedor EIP-1193 que repassa ao anvil,
// com as contas públicas do anvil destravadas (nenhuma chave em arquivo).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createPublicClient, custom, getAddress, toHex, type EIP1193Provider } from 'viem';
import type { Cadeia, Endereco, Hash, Rede, ResultadoEmissao } from '../contracts/tipos';
import { deployedBytecode } from './artefato/certificado.json';
import osaka from './fixtures/runtime-osaka.json';
import { GAS_POR_EMISSAO, MSG_PENDENTE, MSG_RECUSADO, MSG_SEM_TRANSFER, criarCadeia } from './cadeia';
import { REDE } from './rede';
import { ABI } from './referencia';

const temAnvil = spawnSync('anvil', ['--version']).status === 0;
if (!temAnvil) process.stderr.write('[cadeia.test] anvil não está no PATH: suíte pulada (o CI ainda não tem Foundry; pedido ao DevOps).\n');

// Contrato falso: declara tudo (devolve 1 para qualquer chamada, inclusive supportsInterface(0xb45a3c0e)),
// e transferFrom reverte com um erro que não está no ABI (seletor 0xdeadbeef).
const FALSO_RUNTIME = '60003560e01c' + '6323b872dd14' + '601957' + '600160005260206000f3' + '5b' + '63deadbeef60e01b' + '600052' + '60046000fd';
const L = (FALSO_RUNTIME.length / 2).toString(16).padStart(2, '0');
const FALSO_CRIACAO = `0x60${L}600c60003960${L}6000f3${FALSO_RUNTIME}`; // CODECOPY do runtime e RETURN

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
async function recibo<T>(url: string, hash: Hash): Promise<T> {
  for (let i = 0; i < 200; i++) {
    const r = await rpc(url, 'eth_getTransactionReceipt', [hash]);
    if (r) return r as T;
    await new Promise(ok => setTimeout(ok, 50));
  }
  throw new Error(`recibo de ${hash} não apareceu em 10 s`);
}

async function subirAnvil(chainId: number): Promise<{ url: string; proc: ChildProcess }> {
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

interface OpcoesCarteira { chainIdInicial?: number; recusarTroca?: boolean; naoConhece?: boolean; recusarEnvio?: (n: number) => boolean }

function carteiraFalsa(url: string, conta: Endereco, chainIdRede: number, o: OpcoesCarteira = {}) {
  let chainId = o.chainIdInicial ?? chainIdRede;
  const envios: Record<string, unknown>[] = [];
  const chamadas: string[] = [];
  const erro = (code: number, message: string) => Object.assign(new Error(message), { code });
  const provedor = {
    async request({ method, params }: { method: string; params?: unknown[] }) {
      chamadas.push(method);
      switch (method) {
        case 'eth_requestAccounts': case 'eth_accounts': return [conta];
        case 'eth_chainId': return toHex(chainId);
        case 'wallet_switchEthereumChain':
          if (o.recusarTroca) throw erro(4001, 'User rejected the request.');
          if (o.naoConhece) throw erro(4902, 'Unrecognized chain ID');
          chainId = Number((params![0] as { chainId: string }).chainId);
          return null;
        case 'wallet_addEthereumChain':
          chainId = Number((params![0] as { chainId: string }).chainId);
          return null;
        case 'eth_sendTransaction': {
          envios.push(params![0] as Record<string, unknown>);
          if (o.recusarEnvio?.(envios.length)) throw erro(4001, 'MetaMask Tx Signature: User denied transaction signature.');
          return rpc(url, method, params);
        }
        default: return rpc(url, method, params ?? []);
      }
    },
  } as unknown as EIP1193Provider;
  return { provedor, envios, chamadas };
}

const nonce = async (url: string, a: Endereco) => Number(await rpc(url, 'eth_getTransactionCount', [a, 'latest']));

describe.skipIf(!temAnvil)('cadeia contra anvil (chainId 11155111)', () => {
  let url: string;
  let proc: ChildProcess;
  let rede: Rede;
  let contas: Endereco[];
  let dono: Endereco;
  let carteira: ReturnType<typeof carteiraFalsa>;
  let c: Cadeia;
  let contrato: Endereco;
  let txPublicar: Hash;
  let falso: Endereco;
  const URI = 'ipfs://bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy';

  beforeAll(async () => {
    ({ url, proc } = await subirAnvil(11155111));
    const morta = `http://127.0.0.1:${await portaLivre()}`;
    // mesma entrada da Sepolia, só com os RPCs trocados; o primeiro está fora do ar (prova o fallback em ordem)
    rede = { ...REDE, rpcs: [morta, url] };
    contas = ((await rpc(url, 'eth_accounts')) as string[]).map(a => getAddress(a));
    dono = contas[0];
    carteira = carteiraFalsa(url, dono, rede.chainId);
    c = criarCadeia(rede, carteira.provedor);
    await c.conectar();
  }, 30_000);
  afterAll(() => { proc?.kill(); });

  it('a. publicar: dono = conta, reconhecido; tx com chainId explícito', async () => {
    const r = await c.publicar();
    contrato = r.contrato;
    txPublicar = r.txHash;
    expect(txPublicar).toMatch(/^0x[0-9a-f]{64}$/);
    expect(getAddress(`0x${(await rpc(url, 'eth_call', [{ to: contrato, data: '0x8da5cb5b' }, 'latest']) as string).slice(-40)}`)).toBe(dono);
    expect(await c.reconhecido(contrato)).toBe(true);
    for (const e of carteira.envios) expect(e.chainId).toBe(toHex(11155111));
  });

  it('a. contrato qualquer que declara supportsInterface(0xb45a3c0e) = não reconhecido', async () => {
    const hash = await rpc(url, 'eth_sendTransaction', [{ from: contas[5], data: FALSO_CRIACAO }]) as Hash;
    falso = getAddress((await recibo<{ contractAddress: Endereco }>(url, hash)).contractAddress);
    const declara = await rpc(url, 'eth_call', [{ to: falso, data: '0x01ffc9a7b45a3c0e' + '0'.repeat(56) }, 'latest']) as string;
    expect(BigInt(declara)).toBe(1n);
    expect(await c.reconhecido(falso)).toBe(false);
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
    expect(await c.checarContrato(contrato)).toEqual({ ok: true, reconhecido: true });
    const outra = criarCadeia(rede, carteiraFalsa(url, contas[1], rede.chainId).provedor);
    await outra.conectar();
    const r = await outra.checarContrato(contrato);
    expect(r.ok).toBe(false);
    expect(r.reconhecido).toBe(true);
    expect(r.motivo).toMatch(/não é a dona deste contrato/);
    const f = await c.checarContrato(falso);
    expect(f).toMatchObject({ ok: false, reconhecido: false });
    expect(f.motivo).toMatch(/não é a dona/);
  });

  it('c. emitir: repetido não gera 2ª tx, quem já tem é pulado, tokenId vem do recibo (o primeiro é 0)', async () => {
    const [a, b] = [contas[2], contas[3]];
    const primeiro = await c.emitir(contrato, [b], URI, () => undefined);
    expect(primeiro).toMatchObject([{ membro: b, status: 'emitido', tokenId: 0n }]);

    const antes = await nonce(url, dono);
    const progresso: ResultadoEmissao[] = [];
    const r = await c.emitir(contrato, [a, a.toLowerCase() as Endereco, b], URI, x => progresso.push(x));
    expect(await nonce(url, dono)).toBe(antes + 1);
    expect(r).toHaveLength(3); // um resultado por entrada (T02-17)
    expect(r[0]).toMatchObject({ membro: a, status: 'emitido', tokenId: 1n });
    expect(r[1]).toEqual({ membro: a, status: 'pulado-ja-tem' });
    expect(r[2]).toEqual({ membro: b, status: 'pulado-ja-tem' });
    expect(progresso).toEqual(r);
    const { gasUsed } = await recibo<{ gasUsed: string }>(url, r[0].txHash as Hash);
    expect(BigInt(gasUsed)).toBeLessThan(GAS_POR_EMISSAO); // gás fixo do estimar cobre uma emissão real
    for (const e of carteira.envios) expect(e.chainId).toBe(toHex(11155111));
  });

  it('d. simulação falha → falhou e a lista segue; recusa 4001 no 2º envio → para, restantes falhou', async () => {
    // o próprio contrato como membro: não recebe NFT (red team A2.1)
    const segue = await c.emitir(contrato, [contrato, contas[4]], URI, () => undefined);
    expect(segue[0]).toMatchObject({ membro: contrato, status: 'falhou' });
    expect(segue[0].erro).toBe('a simulação recusou: este endereço não aceita certificados (é um contrato ou conta especial)');
    expect(segue[1]).toMatchObject({ membro: contas[4], status: 'emitido', tokenId: 2n });

    const recusa = carteiraFalsa(url, dono, rede.chainId, { recusarEnvio: n => n === 2 });
    const cr = criarCadeia(rede, recusa.provedor);
    await cr.conectar();
    const antes = await nonce(url, dono);
    const r = await cr.emitir(contrato, [contas[6], contas[7], contas[8]], URI, () => undefined);
    expect(await nonce(url, dono)).toBe(antes + 1);
    expect(r.map(x => x.status)).toEqual(['emitido', 'falhou', 'falhou']);
    expect(r[1].erro).toBe(MSG_RECUSADO);
    expect(r[2].erro).toBe('não enviado: recusado na MetaMask');
    expect(recusa.envios).toHaveLength(2); // o 3º nem foi pedido à MetaMask
  });

  it('c. transação pendente na conta (recarregou a página) → nada é enviado, pendente para quem não tem', async () => {
    await rpc(url, 'evm_setAutomine', [false]);
    try {
      await rpc(url, 'eth_sendTransaction', [{ from: dono, to: dono, value: '0x0' }]);
      const envios = carteira.envios.length;
      const r = await c.emitir(contrato, [contas[9], contas[3]], URI, () => undefined);
      expect(r).toEqual([
        { membro: contas[9], status: 'pendente', erro: MSG_PENDENTE },
        { membro: contas[3], status: 'pulado-ja-tem' },
      ]);
      expect(carteira.envios.length).toBe(envios);
    } finally {
      await rpc(url, 'evm_mine');
      await rpc(url, 'evm_setAutomine', [true]);
    }
  });

  it('e. lerToken e listarTokens sem MetaMask: dono, uri, locked, trava com o nome do erro', async () => {
    const leitor = criarCadeia(rede); // sem provedor e sem window.ethereum
    const t = await leitor.lerToken(contrato, 0n);
    expect(t).toEqual({
      contrato, id: 0n, dono: contas[3], tokenURI: URI, locked: true,
      trava: { reverteu: true, erro: 'CertificadoIntransferivel' },
    });
    expect(await leitor.lerToken(contrato, 99n)).toBeNull();
    const todos = await leitor.listarTokens(contrato);
    expect(todos.map(x => x.id)).toEqual([0n, 1n, 2n, 3n]);
    expect(todos.map(x => x.dono)).toEqual([contas[3], contas[2], contas[4], contas[6]]);
    // contrato falso: erro fora do ABI sai pelo seletor
    expect((await leitor.lerToken(falso, 0n))?.trava).toEqual({ reverteu: true, erro: '0xdeadbeef' });
  });

  it('f. recuperarContratos acha o contrato publicado (e não o falso)', async () => {
    expect(await criarCadeia(rede).recuperarContratos(dono)).toEqual([contrato]);
    expect(await criarCadeia(rede).recuperarContratos(contas[5])).toEqual([]);
  });

  it('estimar: publicar pelo estimateGas, emitir pelo gás fixo; faltaWei 0 com saldo', async () => {
    const p = await c.estimar('publicar');
    expect(p.custoWei).toBeGreaterThan(0n);
    expect(p.faltaWei).toBe(0n);
    const e = await c.estimar({ emitir: 3 });
    expect(e.custoWei % (GAS_POR_EMISSAO * 3n)).toBe(0n);
  });

  it('g. conectar: carteira em outra rede e troca recusada → erro legível; 4902 → adiciona a rede', async () => {
    const recusa = criarCadeia(rede, carteiraFalsa(url, dono, rede.chainId, { chainIdInicial: 1, recusarTroca: true }).provedor);
    await expect(recusa.conectar()).rejects.toThrow('A MetaMask está em outra rede. Este site só funciona na Sepolia');
    const nova = carteiraFalsa(url, dono, rede.chainId, { chainIdInicial: 1, naoConhece: true });
    expect((await criarCadeia(rede, nova.provedor).conectar()).chainId).toBe(11155111);
    expect(nova.chamadas).toContain('wallet_addEthereumChain');
    await expect(criarCadeia(rede).conectar()).rejects.toThrow('Não achei a MetaMask');
  });
});

describe.skipIf(!temAnvil)('f. mesma camada com OUTRA entrada de rede (anvil 31337)', () => {
  let url: string;
  let proc: ChildProcess;
  beforeAll(async () => { ({ url, proc } = await subirAnvil(31337)); }, 30_000);
  afterAll(() => { proc?.kill(); });

  it('publicar + emitir + lerToken + recuperarContratos só trocando a entrada', async () => {
    const rede: Rede = { chainId: 31337, nome: 'Anvil', rpcs: [url], explorador: 'http://explorador.local/', gatewaysIpfs: [], faucet: '' };
    const contas = ((await rpc(url, 'eth_accounts')) as string[]).map(a => getAddress(a));
    const carteira = carteiraFalsa(url, contas[0], 31337);
    const c = criarCadeia(rede, carteira.provedor);
    expect((await c.conectar()).chainId).toBe(31337);
    const { contrato } = await c.publicar();
    const [r] = await c.emitir(contrato, [contas[1]], 'ipfs://x', () => undefined);
    expect(r).toMatchObject({ status: 'emitido', tokenId: 0n });
    expect(await criarCadeia(rede).lerToken(contrato, 0n)).toMatchObject({ dono: contas[1], locked: true, trava: { reverteu: true } });
    expect(await criarCadeia(rede).recuperarContratos(contas[0])).toEqual([contrato]);
    expect(c.linkExplorador(contrato, 'address')).toBe(`http://explorador.local/address/${contrato}`);
    for (const e of carteira.envios) expect(e.chainId).toBe(toHex(31337));
    // a carteira na Sepolia é recusada por esta entrada
    await expect(criarCadeia(rede, carteiraFalsa(url, contas[0], 31337, { chainIdInicial: 11155111, recusarTroca: true }).provedor).conectar())
      .rejects.toThrow('só funciona na Anvil');
  });
});

describe.skipIf(!temAnvil)('volta 2: substituída na MetaMask, duas abas, repetido no relato (anvil próprio)', () => {
  let url: string;
  let proc: ChildProcess;
  let rede: Rede;
  let contas: Endereco[];
  let contrato: Endereco;
  let carteira: ReturnType<typeof carteiraFalsa>;
  const saldo = async (m: Endereco) =>
    BigInt(await rpc(url, 'eth_call', [{ to: contrato, data: `0x70a08231${m.slice(2).toLowerCase().padStart(64, '0')}` }, 'latest']) as string);
  const nova = async () => { const x = criarCadeia(rede, carteira.provedor); await x.conectar(); return x; };

  beforeAll(async () => {
    ({ url, proc } = await subirAnvil(11155111));
    rede = { ...REDE, rpcs: [url] };
    contas = ((await rpc(url, 'eth_accounts')) as string[]).map(a => getAddress(a));
    carteira = carteiraFalsa(url, contas[0], rede.chainId);
    ({ contrato } = await (await nova()).publicar());
  }, 30_000);
  afterAll(() => { proc?.kill(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('D1. tx cancelada na MetaMask (substituta de 0 ETH, mesma nonce) → falhou com o hash minerado; a lista segue', async () => {
    const [m1, m2] = [contas[1], contas[2]];
    const fetchReal = globalThis.fetch;
    let original: Hash | undefined;
    let substituta: Hash | undefined;
    let trocou = false;
    // "Cancelar" da MetaMask: a safeMint fica no mempool; quando o viem a vê pendente, entra uma de 0 ETH para si
    // mesma com a mesma nonce e gás maior, e só ela é minerada.
    vi.stubGlobal('fetch', async (u: string, init?: RequestInit) => {
      const resp = await fetchReal(u, init);
      if (original && !trocou && String(init?.body).includes('eth_getTransactionByHash') && String(init?.body).includes(original)) {
        trocou = true;
        const tx = await rpc(url, 'eth_getTransactionByHash', [original]) as { nonce: string; maxFeePerGas: string; maxPriorityFeePerGas: string };
        substituta = await rpc(url, 'eth_sendTransaction', [{
          from: contas[0], to: contas[0], value: '0x0', nonce: tx.nonce,
          maxFeePerGas: toHex(BigInt(tx.maxFeePerGas) * 2n), maxPriorityFeePerGas: toHex(BigInt(tx.maxPriorityFeePerGas) * 2n),
        }]) as Hash;
        await rpc(url, 'evm_mine');
        await rpc(url, 'evm_setAutomine', [true]);
      }
      return resp;
    });
    const envios = carteira.envios.length;
    const provedorOriginal = carteira.provedor.request.bind(carteira.provedor);
    const espiao = {
      async request(a: { method: string; params?: unknown[] }) {
        if (a.method === 'eth_sendTransaction' && !original) {
          await rpc(url, 'evm_setAutomine', [false]);
          original = await provedorOriginal(a as never) as Hash;
          return original;
        }
        return provedorOriginal(a as never);
      },
    } as unknown as EIP1193Provider;
    const cc = criarCadeia(rede, espiao);
    await cc.conectar();
    const r = await cc.emitir(contrato, [m1, m2], 'ipfs://x', () => undefined);
    expect(substituta).toBeDefined();
    expect(substituta).not.toBe(original);
    expect(r[0]).toEqual({ membro: m1, status: 'falhou', txHash: substituta, erro: MSG_SEM_TRANSFER });
    expect(r[1]).toMatchObject({ membro: m2, status: 'emitido', tokenId: 0n });
    expect(carteira.envios.length - envios).toBe(2);
    // pela fila (o nó da carteira): m1 ficou sem certificado
    const fila = createPublicClient({ transport: custom(espiao) });
    expect(await fila.readContract({ address: contrato, abi: ABI, functionName: 'balanceOf', args: [m1] })).toBe(0n);
    expect(await saldo(m2)).toBe(1n);
  });

  it('D2. duas abas emitindo o mesmo membro ao mesmo tempo (navigator.locks simulado) → 1 emitido, 1 pulado-ja-tem, 1 envio', async () => {
    let fila: Promise<unknown> = Promise.resolve();
    const pedidos: string[] = [];
    const locks = {
      request: (nome: string, f: () => Promise<unknown>) => {
        pedidos.push(nome);
        const vez = fila.then(f);
        fila = vez.catch(() => undefined);
        return vez;
      },
    };
    vi.stubGlobal('navigator', { locks });
    const [abaA, abaB] = [await nova(), await nova()];
    const envios = carteira.envios.length;
    const m = contas[3];
    const [ra, rb] = await Promise.all([
      abaA.emitir(contrato, [m], 'ipfs://x', () => undefined),
      abaB.emitir(contrato, [m], 'ipfs://x', () => undefined),
    ]);
    expect(pedidos).toEqual(['espm-emitir', 'espm-emitir']);
    expect([ra[0].status, rb[0].status].sort()).toEqual(['emitido', 'pulado-ja-tem']);
    expect(carteira.envios.length - envios).toBe(1);
    expect(await saldo(m)).toBe(1n);
  });

  it('T02-38. checarContrato com bytecode de lixo (0xfe, opcode inválido) → ok:false com motivo, sem exceção', async () => {
    const c = await nova();
    for (const [i, codigo] of ['0xfe', '0x5b5b00fe', '0x6000ff'].entries()) {
      const lixo = getAddress(`0x00000000000000000000000000000000000f${i}f${i}f`);
      await rpc(url, 'anvil_setCode', [lixo, codigo]);
      const r = await c.checarContrato(lixo);
      expect(r).toMatchObject({ ok: false, reconhecido: false });
      expect(r.motivo).toMatch(/não tem a função owner\(\)/);
    }
  });

  it('T02-17. [A, B, A, C] com C já tendo certificado → 4 resultados na ordem, 4 progressos, 2 transações', async () => {
    const [a, b, cc] = [contas[4], contas[5], contas[6]];
    const c = await nova();
    await c.emitir(contrato, [cc], 'ipfs://x', () => undefined);
    const envios = carteira.envios.length;
    const progresso: ResultadoEmissao[] = [];
    const r = await c.emitir(contrato, [a, b, a, cc], 'ipfs://x', x => progresso.push(x));
    expect(r.map(x => [x.membro, x.status])).toEqual([
      [a, 'emitido'], [b, 'emitido'], [a, 'pulado-ja-tem'], [cc, 'pulado-ja-tem'],
    ]);
    expect(progresso).toEqual(r);
    expect(carteira.envios.length - envios).toBe(2);
  });
});
