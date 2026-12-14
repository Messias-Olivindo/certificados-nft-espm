// @vitest-environment node
// Sem rede: validarEnderecos, Sourcify e gateways com fetch simulado, links. Não chama o Sourcify de verdade.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EIP1193Provider } from 'viem';
import type { Address, IssuanceResult } from '../contracts/types';
import artifact from './artifact/certificate.json';
import {
  ContractFunctionExecutionError, ContractFunctionRevertedError, HttpRequestError, TimeoutError, encodeErrorResult, toHex,
} from 'viem';
import { GAS_PER_ISSUANCE, MSG_NOT_ACCEPTS,MSG_SOURCIFY_BUSY, createChain, translateError } from './chain';
import { ABI } from './reference';
import { NETWORK } from './network';
import { loadComplete } from './reference';

const c = createChain(NETWORK);
const CONTRACT = '0x5FbDB2315678afecb367f032d93F642f64180aa3' as Address;
const A = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

describe('h. validarEnderecos', () => {
  it('recusa inválido, checksum errado, repetido, zero e o contrato, com a linha; normaliza minúsculo; ignora vazia', () => {
    const text = [
      A.toLowerCase(),                              // 1 ok, vira checksum
      '',                                           // 2 vazia
      '0x1234',                                     // 3 inválido
      A,                                            // 4 repetido da 1
      '0x0000000000000000000000000000000000000000', // 5 zero
      CONTRACT.toLowerCase(),                       // 6 o contrato
      '0x70997970c51812dc3a010c7d01b50e0d17dc79C8', // 7 maiúsculas erradas
      '  0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC  ', // 8 ok com espaço
    ].join('\r\n');
    const r = c.validarEnderecos(text, CONTRACT);
    expect(r.validos).toEqual([A, '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC']);
    expect(r.erros.map(e => [e.linha, e.motivo.split(':')[0].split(' (')[0]])).toEqual([
      [3, 'endereço inválido'],
      [4, 'repetido'],
      [5, 'endereço zero'],
      [6, 'é o endereço do próprio contrato, não de um membro'],
      [7, 'as maiúsculas e minúsculas não conferem'],
    ]);
    expect(r.erros[1].motivo).toBe('repetido (já está na linha 1)');
  });

  it('sem contrato informado, o endereço do contrato passa', () => {
    expect(c.validarEnderecos(CONTRACT).validos).toEqual([CONTRACT]);
  });
});

describe('i. verificarSourcify (fetch simulado)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  it('202 + job com match → verificado, com o corpo certo', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(response(202, { verificationId: 'abc' }))
      .mockResolvedValueOnce(response(200, { isJobCompleted: true, contract: { match: 'exact_match' } }));
    vi.stubGlobal('fetch', f);
    expect(await c.verificarSourcify(CONTRACT)).toBe('verificado');
    const [url, init] = f.mock.calls[0];
    expect(url).toBe(`https://sourcify.dev/server/v2/verify/11155111/${CONTRACT}`);
    const body = JSON.parse(init.body);
    expect(body.contractIdentifier).toBe('contracts/Certificado.sol:Certificado');
    expect(body.compilerVersion).toBe('0.8.34+commit.80d5c536');
    expect(body.stdJsonInput).toEqual(artifact.solcInput);
    expect(f.mock.calls[1][0]).toBe('https://sourcify.dev/server/v2/verify/abc');
  });

  it('409 → ja-verificado; job com erro → falhou; erro de rede → falhou sem exceção', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(409, { customCode: 'already_verified' })));
    expect(await c.verificarSourcify(CONTRACT)).toBe('ja-verificado');
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(response(202, { verificationId: 'x' }))
      .mockResolvedValueOnce(response(200, { isJobCompleted: true, contract: { match: null }, error: { customCode: 'no_match' } })));
    expect(await c.verificarSourcify(CONTRACT)).toBe('falhou');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await c.verificarSourcify(CONTRACT)).toBe('falhou');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(500, {})));
    expect(await c.verificarSourcify(CONTRACT)).toBe('falhou');
  });
});

describe('i. verificarSourcify com 429 (fetch simulado, timers falsos)', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const r429 = (header?: string, body: unknown = {}) =>
    new Response(JSON.stringify(body), { status: 429, headers: header ? { 'retry-after': header } : {} });
  const ok = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const posts = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter(([, init]) => init?.method === 'POST').length;

  async function prepare(...responses: Response[]) {
    await loadComplete(); // o import dinâmico fora dos timers falsos
    const f = vi.fn();
    for (const r of responses) f.mockResolvedValueOnce(r);
    vi.stubGlobal('fetch', f);
    vi.useFakeTimers();
    return f;
  }

  it('(a) 429 e depois sucesso → verificado, com o POST chamado 2 vezes', async () => {
    const f = await prepare(r429('5'), ok(202, { verificationId: 'v' }), ok(200, { isJobCompleted: true, contract: { match: 'exact_match' } }));
    const c = createChain(NETWORK);
    const p = c.verificarSourcify(CONTRACT);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(posts(f)).toBe(1); // respeita o Retry-After de 5 s
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe('verificado');
    expect(posts(f)).toBe(2);
    expect(c.ultimoErroSourcify()).toBeUndefined();
  });

  it('(b) 429 duas vezes → falhou com a mensagem legível, sem 3ª chamada', async () => {
    const f = await prepare(r429(undefined, { retryAfterSeconds: 10 }), r429('10'));
    const c = createChain(NETWORK);
    const p = c.verificarSourcify(CONTRACT);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await p).toBe('falhou');
    expect(c.ultimoErroSourcify()).toBe('Sourcify ocupado (limite de pedidos); tente de novo em 1 minuto');
    expect(c.ultimoErroSourcify()).toBe(MSG_SOURCIFY_BUSY);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('(c) sem Retry-After nem retryAfterSeconds → espera 60 s; pedido acima de 65 s fica em 65 s', async () => {
    const f = await prepare(r429(), ok(409, { customCode: 'already_verified' }));
    const p = createChain(NETWORK).verificarSourcify(CONTRACT);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(posts(f)).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe('ja-verificado');
    expect(posts(f)).toBe(2);

    const g = await prepare(r429('600'), ok(409, {}));
    const q = createChain(NETWORK).verificarSourcify(CONTRACT);
    await vi.advanceTimersByTimeAsync(64_999);
    expect(posts(g)).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await q).toBe('ja-verificado');
  });
});

describe('i. linkRemix e linkExplorador', () => {
  it('linkRemix: fonte em base64 (UTF-8) e versão/evm do artefato', async () => {
    await loadComplete();
    const link = c.linkRemix(CONTRACT);
    const m = /^https:\/\/remix\.ethereum\.org\/#code=([A-Za-z0-9+/=]+)&version=soljson-v0\.8\.34\+commit\.80d5c536\.js&evmVersion=cancun&optimize=false$/.exec(link);
    expect(m).not.toBeNull();
    const source = new TextDecoder().decode(Uint8Array.from(atob(m![1]), ch => ch.charCodeAt(0)));
    expect(source).toBe(artifact.solcInput.sources['contracts/Certificado.sol'].content);
  });

  it('linkExplorador usa o explorador da entrada de rede', () => {
    expect(c.linkExplorador(CONTRACT, 'address')).toBe(`https://sepolia.etherscan.io/address/${CONTRACT}`);
    expect(c.linkExplorador(CONTRACT, 'token')).toBe(`https://sepolia.etherscan.io/token/${CONTRACT}`);
    expect(c.linkExplorador(`0x${'ab'.repeat(32)}`, 'tx')).toBe(`https://sepolia.etherscan.io/tx/0x${'ab'.repeat(32)}`);
  });

  it('REDES_PERMITIDAS: Sepolia com 2+ RPCs e faucet', () => {
    expect(NETWORK.chainId).toBe(11155111);
    expect(NETWORK.rpcs.length).toBeGreaterThanOrEqual(2);
    expect(NETWORK.faucet).toMatch(/^https:\/\//);
  });

  // Obrigatório (spec item 1): lista E ordem fixas, medidas no runner do GitHub Actions; o Frontend tenta nesta ordem.
  it('REDE.gatewaysIpfs é exatamente pinata, 4everland, ipfs.io, nesta ordem, com /ipfs/ no fim', () => {
    expect(NETWORK.gatewaysIpfs).toEqual(['https://gateway.pinata.cloud/ipfs/', 'https://4everland.io/ipfs/', 'https://ipfs.io/ipfs/']);
  });
});

describe('P1. RPC público 1 bloco atrás da MetaMask (pub e fila simulados, timers falsos)', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('fila no bloco N+1 com o membro já tendo 1 certificado; pub parado em N com balanceOf 0 → pulado-ja-tem e 0 envios', async () => {
    const N = 100;
    const uint = (n: number) => `0x${n.toString(16).padStart(64, '0')}`;
    const OWNER = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
    const pubMethods: string[] = [];
    // pub: nó público parado no bloco N, onde o membro ainda não tem certificado
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const { id, method } = JSON.parse(init.body as string) as { id: number; method: string };
      pubMethods.push(method);
      const result = { eth_blockNumber: toHex(N), eth_call: uint(0), eth_getBalance: '0x0', eth_chainId: '0xaa36a7' }[method];
      return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }));
    }));
    // fila: o nó da MetaMask já tem o bloco N+1, com o certificado do membro
    const submissions: unknown[] = [];
    const provider = {
      async request({ method, params }: { method: string; params?: unknown[] }) {
        switch (method) {
          case 'eth_requestAccounts': case 'eth_accounts': return [OWNER];
          case 'eth_chainId': return '0xaa36a7';
          case 'eth_getTransactionCount': return '0x1';
          case 'eth_blockNumber': return toHex(N + 1);
          case 'eth_call': return uint(params![1] === toHex(N + 1) ? 1 : 0);
          case 'eth_sendTransaction': submissions.push(params); throw new Error('não devia enviar');
          default: throw new Error(`inesperado: ${method}`);
        }
      },
    } as unknown as EIP1193Provider;
    const chain = createChain({ ...NETWORK, rpcs: ['http://pub.atrasado'] }, provider);
    await chain.conectar();
    vi.useFakeTimers();
    const progress: IssuanceResult[] = [];
    const p = chain.emitir(CONTRACT, [A as Address], 'ipfs://x', r => progress.push(r));
    await vi.advanceTimersByTimeAsync(16_000);
    expect(await p).toEqual([{ membro: A, status: 'pulado-ja-tem' }]);
    expect(progress).toHaveLength(1);
    expect(submissions).toHaveLength(0);
    // esperou o pub 15 s (16 leituras) e, como seguiu atrás, leu o saldo pela fila
    expect(pubMethods.filter(m => m === 'eth_blockNumber')).toHaveLength(16);
    expect(pubMethods).not.toContain('eth_call');
  });
});

describe('linkRemix antes do artefato carregar', () => {
  it('não lança: devolve vazio e dispara o carregamento', async () => {
    vi.resetModules(); // referencia.ts novo, sem o artefato carregado
    const { createChain: nova } = await import('./chain');
    const { sourceLoaded, loadComplete: load } = await import('./reference');
    expect(sourceLoaded()).toBeUndefined();
    expect(nova(NETWORK).linkRemix(CONTRACT)).toBe('');
    await load();
    expect(nova(NETWORK).linkRemix(CONTRACT)).toMatch(/^https:\/\/remix\.ethereum\.org\/#code=/);
  });
});

describe('T02-33. RPC pendurado (fetch simulado, timers falsos)', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('o 1º RPC não responde nunca → em 8 s passa para o 2º e a leitura termina', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit) => {
      if (url.includes('pendurado')) {
        return new Promise((_, not) => init.signal?.addEventListener('abort', () => not(new DOMException('abortado', 'AbortError'))));
      }
      const { id } = JSON.parse(init.body as string) as { id: number };
      return Promise.resolve(new Response(JSON.stringify({ jsonrpc: '2.0', id, result: '0x' })));
    }));
    vi.useFakeTimers();
    let pronto = false;
    const p = createChain({ ...NETWORK, rpcs: ['http://pendurado', 'http://ok'] }).reconhecido(CONTRACT).finally(() => { pronto = true; });
    await vi.advanceTimersByTimeAsync(7_999);
    expect(pronto).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe(false);
  });
});

describe('tradução dos erros (sem URL, JSON nem hex cru)', () => {
  const URL_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
  const withoutLeak = (m: string) => {
    expect(m).not.toContain('http');
    expect(m).not.toContain('{');
    expect(m).not.toMatch(/0x[0-9a-f]/i);
  };

  it('rede fora → "não deu para falar com a rede Sepolia; tente de novo"', () => {
    const m = translateError(new HttpRequestError({ url: URL_RPC, body: { method: 'eth_call' }, status: 503 }), 'Sepolia');
    expect(m).toBe('não deu para falar com a rede Sepolia; tente de novo');
    withoutLeak(m);
  });

  it('timeout → a mesma mensagem de rede', () => {
    const m = translateError(new TimeoutError({ url: URL_RPC, body: { method: 'eth_call' } }), 'Sepolia');
    expect(m).toBe('não deu para falar com a rede Sepolia; tente de novo');
  });

  it('ERC721InvalidReceiver → "este endereço não aceita certificados (é um contrato ou conta especial)"', () => {
    const data = encodeErrorResult({ abi: ABI, errorName: 'ERC721InvalidReceiver', args: [CONTRACT] });
    const e = new ContractFunctionExecutionError(new ContractFunctionRevertedError({ abi: ABI, data, functionName: 'safeMint' }),
      { abi: ABI, functionName: 'safeMint', args: [CONTRACT, 'ipfs://x'], contractAddress: CONTRACT });
    const m = translateError(e, 'Sepolia');
    expect(m).toBe(MSG_NOT_ACCEPTS);
    expect(m).toBe('este endereço não aceita certificados (é um contrato ou conta especial)');
    withoutLeak(m);
  });

  it('erro fora do ABI (só o seletor) → texto sem hex', () => {
    const e = new ContractFunctionExecutionError(new ContractFunctionRevertedError({ abi: ABI, data: '0xdeadbeef', functionName: 'safeMint' }),
      { abi: ABI, functionName: 'safeMint', args: [CONTRACT, 'ipfs://x'], contractAddress: CONTRACT });
    const m = translateError(e, 'Sepolia');
    expect(m).toBe('o contrato recusou sem dizer o motivo');
  });

  it('endereço com 0X maiúsculo → "endereço deve começar com 0x minúsculo", não o motivo de checksum', () => {
    const r = c.validarEnderecos(`0X${A.slice(2)}`);
    expect(r.validos).toEqual([]);
    expect(r.erros).toEqual([{ linha: 1, texto: `0X${A.slice(2)}`, motivo: 'endereço deve começar com 0x minúsculo' }]);
  });
});

describe('retomar (B-P1: recarregar a página)', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  // RPC simulado: só o que estimar({ emitir }) lê (preço do gás e saldo)
  function simulateRpc() {
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init: { body: string }) => {
      const { id, method } = JSON.parse(init.body) as { id: number; method: string };
      const result = method === 'eth_gasPrice' ? '0x3b9aca00' : method === 'eth_getBalance' ? '0xde0b6b3a7640000' : null;
      return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { headers: { 'content-type': 'application/json' } });
    }));
  }
  const providerFake = { request: vi.fn() } as unknown as EIP1193Provider;

  it('antes de retomar a cadeia não tem conta; depois, estimar funciona sem nenhum eth_requestAccounts', async () => {
    simulateRpc();
    const k = createChain(NETWORK, providerFake);
    await expect(k.estimar({ emitir: 1 })).rejects.toThrow('Conecte a MetaMask primeiro.');
    await expect(k.checarContrato(CONTRACT)).rejects.toThrow('Conecte a MetaMask primeiro.');
    k.retomar(A.toLowerCase() as Address);
    const e = await k.estimar({ emitir: 1 });
    expect(e.faltaWei).toBe(0n);
    expect(e.custoWei).toBe(GAS_PER_ISSUANCE * 1_000_000_000n);
    expect(providerFake.request).not.toHaveBeenCalled();
  });

  it('retomar não pula a conferência da MetaMask na hora de assinar: conta diferente = recusa', async () => {
    simulateRpc();
    const other = { request: vi.fn(async ({ method }: { method: string }) => (method === 'eth_accounts' ? [CONTRACT] : '0xaa36a7')) } as unknown as EIP1193Provider;
    const k = createChain(NETWORK, other);
    k.retomar(A as Address);
    await expect(k.publicar()).rejects.toThrow('A conta da MetaMask mudou desde que você conectou');
  });
});
