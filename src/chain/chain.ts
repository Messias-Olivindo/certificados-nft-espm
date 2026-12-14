import {
  BaseError, ContractFunctionRevertedError, ContractFunctionZeroDataError, HttpRequestError, TimeoutError,
  createPublicClient, createWalletClient, custom, defineChain, encodeDeployData, fallback, getAddress,
  getContractAddress, http, isAddress, isAddressEqual, parseEventLogs, toHex, zeroAddress,
  type EIP1193Provider, type PublicClient, type Transport,
} from 'viem';
import type {
  Chain, ContractCheck, Address, Hash, Network, IssuanceResult, TokenInfo, AddressesValidation,
} from '../contracts/types';
import { ABI, EVM_VERSION, SOLC_VERSION, matchesWithReference, loadComplete, sourceLoaded } from './reference';

// Doc oficial da API v2 (medida 10/12): https://sourcify.dev/server/api-docs/swagger.json
// POST /v2/verify/{chainId}/{address} → 202 {verificationId} | 409 already_verified; GET /v2/verify/{id} → {isJobCompleted, contract.match, error}
const SOURCIFY = 'https://sourcify.dev/server';
// shortcut: gás fixo por emissão; medido 190.750 no anvil --hardfork osaka (Sepolia), teste c confere; suba se mudar o contrato
export const GAS_PER_ISSUANCE = 250_000n;
const LIMIT_TOKENS = 500n;
// shortcut: só os 200 nonces mais recentes da conta; carteira com mais de 200 tx depois do deploy não acha o contrato (aí: varrer logs)
const LIMIT_NONCES = 200;
const BLOCK_READING = 20;
const DESTINATIONS_LOCK: Address[] = ['0x000000000000000000000000000000000000dEaD', '0x000000000000000000000000000000000000bEEF'];

export const MSG_PENDING = 'há uma transação pendente na MetaMask; espere ela confirmar';
export const MSG_REFUSED = 'não enviado: recusado na MetaMask';
export const MSG_WITHOUT_TRANSFER = 'a transação confirmou mas não emitiu (cancelada ou substituída na MetaMask?)';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export const MSG_SOURCIFY_BUSY = 'Sourcify ocupado (limite de pedidos); tente de novo em 1 minuto';

/** Quanto esperar depois de um 429: header Retry-After ou retryAfterSeconds do corpo; padrão 60 s, teto 65 s. */
async function waitOf429(r: Response): Promise<number> {
  let s = Number(r.headers.get('retry-after'));
  if (!(s > 0)) {
    try { s = Number((await r.json() as { retryAfterSeconds?: unknown }).retryAfterSeconds); } catch { s = NaN; }
  }
  return Math.min(s > 0 ? s : 60, 65) * 1_000;
}

function hasCode(e: unknown, code: number): boolean {
  let x: unknown = e;
  for (let i = 0; x && i < 10; i++) {
    if ((x as { code?: unknown }).code === code) return true;
    x = (x as { cause?: unknown }).cause;
  }
  return false;
}

const isNetwork = (e: unknown) =>
  e instanceof BaseError && !!e.walk(x => x instanceof HttpRequestError || x instanceof TimeoutError);

const reversal = (e: unknown) =>
  e instanceof BaseError ? e.walk(x => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null : null;

/** O contrato respondeu "não" (reverteu ou não tem a função). Erro de rede não conta. */
const refusedInContract = (e: unknown) =>
  !!reversal(e) || (e instanceof BaseError && !!e.walk(x => x instanceof ContractFunctionZeroDataError));

/** Nome do erro customizado se o ABI tiver, senão o seletor 0x........ */
function nameOfError(e: unknown): string {
  const r = reversal(e);
  if (!r) return e instanceof BaseError ? e.shortMessage : String(e);
  if (r.data && r.data.errorName !== 'Error') return r.data.errorName;
  return r.reason ?? r.signature ?? r.raw?.slice(0, 10) ?? 'reverteu sem motivo';
}

export const MSG_NOT_ACCEPTS = 'este endereço não aceita certificados (é um contrato ou conta especial)';

/** Motivo em português para a tela: sem URL, JSON do pedido nem hex cru (T02-33/19/14-16). */
export function translateError(e: unknown, nameNetwork: string): string {
  if (isNetwork(e)) return `não deu para falar com a rede ${nameNetwork}; tente de novo`;
  const name = nameOfError(e);
  if (name === 'ERC721InvalidReceiver') return MSG_NOT_ACCEPTS;
  return name.startsWith('0x') ? 'o contrato recusou sem dizer o motivo' : name;
}

// retomar: depois de recarregar a página, a sessão reconfirmou a conta sem pop-up; a cadeia passa a usá-la sem pedir eth_requestAccounts.
// Assinar continua passando por carteiraConferida (conta e rede da MetaMask na hora).
export type RealChain = Chain & { ultimoErroSourcify(): string | undefined; retomar(account: Address): void };

export function createChain(network: Network, provider?: EIP1193Provider): RealChain {
  const chain = defineChain({
    id: network.chainId,
    name: network.nome,
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: network.rpcs } },
    blockExplorers: { default: { name: 'Explorador', url: network.explorador } },
  });
  // retryCount 0 no http: RPC fora do ar passa direto para o próximo (o fallback refaz a lista inteira);
  // teto de 8 s por RPC: um pendurado não segura a tela (T02-33)
  const pub = createPublicClient({
    chain, transport: fallback(network.rpcs.map(u => http(u, { retryCount: 0, timeout: 8_000 }))), pollingInterval: 1_000,
  });
  const msgNetwork = `A MetaMask está em outra rede. Este site só funciona na ${network.nome}: aceite a troca de rede na MetaMask e clique em conectar de novo.`;
  let account: Address | undefined;
  let issuing = false;

  function providerCurrent(): EIP1193Provider {
    const p = provider ?? (globalThis as { ethereum?: EIP1193Provider }).ethereum;
    if (!p) throw new Error('Não achei a MetaMask neste navegador. Use o computador com a extensão MetaMask instalada (como na aula) e recarregue a página.');
    return p;
  }
  // O viem tira o chainId do eth_sendTransaction de conta JSON-RPC; ele volta aqui, e a MetaMask recusa a tx
  // se a rede dela for outra (desenho §5).
  const wallet = () => {
    const p = providerCurrent();
    return createWalletClient({
      chain,
      transport: custom({
        request: ({ method, params }) => p.request({
          method,
          params: method === 'eth_sendTransaction' ? [{ ...params[0], chainId: toHex(network.chainId) }] : params,
        } as Parameters<EIP1193Provider['request']>[0]),
      }),
    });
  };

  function errorReadable(e: unknown): Error {
    if (hasCode(e, 4001)) return new Error('Você recusou na MetaMask. Nada foi enviado.');
    if (isNetwork(e)) return new Error(translateError(e, network.nome));
    const text = e instanceof BaseError ? e.shortMessage : String(e);
    if (/insufficient funds/i.test(e instanceof BaseError ? e.message : text)) {
      return new Error(`Saldo insuficiente na carteira. Pegue ETH de teste no faucet: ${network.faucet}`);
    }
    return new Error(text);
  }

  function requireAccount(): Address {
    if (!account) throw new Error('Conecte a MetaMask primeiro.');
    return account;
  }

  // Antes de assinar: a MetaMask ainda está na mesma conta e na rede da entrada.
  async function walletVerified() {
    const c = requireAccount();
    const w = wallet();
    const [current] = await w.getAddresses();
    if (!current || !isAddressEqual(current, c)) throw new Error('A conta da MetaMask mudou desde que você conectou. Clique em conectar de novo.');
    if ((await w.getChainId()) !== network.chainId) throw new Error(msgNetwork);
    return { w, conta: c };
  }

  const read = (contract: Address, functionName: string, args: readonly unknown[] = []) =>
    pub.readContract({ address: contract, abi: ABI, functionName, args });

  async function connect() {
    const w = wallet();
    let accounts: Address[];
    try {
      accounts = await w.requestAddresses();
    } catch (e) {
      if (hasCode(e, 4001)) throw new Error('Você recusou a conexão na MetaMask. Clique em conectar de novo e aceite.', { cause: e });
      if (hasCode(e, -32002)) throw new Error('A MetaMask já tem um pedido aberto: clique no ícone da MetaMask no navegador e responda.', { cause: e });
      throw errorReadable(e);
    }
    if (!accounts.length) throw new Error('A MetaMask não liberou nenhuma conta. Desbloqueie a MetaMask e tente de novo.');
    if ((await w.getChainId()) !== network.chainId) {
      try {
        await w.switchChain({ id: network.chainId });
      } catch (e) {
        if (!hasCode(e, 4902)) throw new Error(msgNetwork, { cause: e });
        try { await w.addChain({ chain }); } catch { throw new Error(msgNetwork); }
      }
      if ((await w.getChainId()) !== network.chainId) throw new Error(msgNetwork);
    }
    account = getAddress(accounts[0]);
    void loadComplete().catch(() => undefined); // telas 3-5 vêm depois; a pública não conecta
    return { conta: account, chainId: network.chainId, saldoWei: await pub.getBalance({ address: account }) };
  }

  function resume(c: Address) {
    account = getAddress(c);
    void loadComplete().catch(() => undefined);
  }

  async function estimate(action: 'publicar' | { emitir: number }) {
    const c = requireAccount();
    const [priceGas, balance] = await Promise.all([pub.getGasPrice(), pub.getBalance({ address: c })]);
    let gas = GAS_PER_ISSUANCE * BigInt(action === 'publicar' ? 0 : action.emitir);
    if (action === 'publicar') {
      const { bytecode } = await loadComplete();
      gas = await pub.estimateGas({ account: c, data: encodeDeployData({ abi: ABI, bytecode, args: [c] }) });
    }
    const costWei = gas * priceGas;
    return { custoWei: costWei, faltaWei: costWei > balance ? costWei - balance : 0n };
  }

  async function publish() {
    const { w, conta: c } = await walletVerified();
    const { bytecode } = await loadComplete();
    let hash: Hash;
    try {
      // initialOwner = conta conectada, sem campo editável (red team A4.3)
      hash = await w.deployContract({ abi: ABI, bytecode, args: [c], account: c, chain });
    } catch (e) {
      throw errorReadable(e);
    }
    const r = await pub.waitForTransactionReceipt({ hash });
    if (r.status !== 'success' || !r.contractAddress) {
      throw new Error(`A publicação foi enviada mas falhou na blockchain. Veja no explorador: ${linkExplorer(hash, 'tx')}`);
    }
    return { contrato: getAddress(r.contractAddress), txHash: hash };
  }

  async function checkContract(contract: Address): Promise<ContractCheck> {
    const c = requireAccount();
    const code = await pub.getCode({ address: contract });
    const recognized = matchesWithReference(code);
    const failure = (reason: string) => ({ ok: false, reconhecido: recognized, motivo: reason });
    if (!code || code === '0x') {
      return failure(`Não há contrato neste endereço na ${network.nome}. Confira se copiou o endereço certo.`);
    }
    const retry = async <T>(f: () => Promise<T>): Promise<T | undefined> => {
      // lixo no endereço (opcode inválido etc.) também é "não tem a função"; só erro de rede sobe (T02-38)
      try { return await f(); } catch (e) { if (isNetwork(e)) throw e; return undefined; }
    };
    const owner = await retry(() => read(contract, 'owner') as Promise<Address>);
    if (!owner) return failure('Este contrato não tem a função owner() do padrão da aula: publique o de referência.');
    if (!isAddressEqual(owner, c)) {
      return failure(`A carteira conectada não é a dona deste contrato (a dona termina em ${owner.slice(-4)}). Conecte a carteira que publicou o contrato ou publique um novo.`);
    }
    if (!(await retry(() => read(contract, 'supportsInterface', ['0xb45a3c0e'])))) {
      return failure('Este contrato não tem a trava de intransferível (EIP-5192) do padrão da aula: publique o de referência.');
    }
    const mint = await retry(() => pub.simulateContract({
      address: contract, abi: ABI, functionName: 'safeMint', args: [c, 'ipfs://teste'], account: c,
    }));
    if (!mint) return failure('Este contrato não tem a função de emitir do padrão da aula: publique o de referência.');
    return { ok: true, reconhecido: recognized };
  }

  function validateAddresses(text: string, contract?: Address): AddressesValidation {
    const valid: Address[] = [];
    const errors: AddressesValidation['erros'] = [];
    const seen = new Map<string, number>();
    text.split(/\r?\n/).forEach((raw, i) => {
      const t = raw.trim();
      const row = i + 1;
      if (!t) return;
      const error = (reason: string) => errors.push({ linha: row, texto: t, motivo: reason });
      if (!isAddress(t)) {
        if (t.startsWith('0X')) return error('endereço deve começar com 0x minúsculo');
        if (isAddress(t.toLowerCase())) return error('as maiúsculas e minúsculas não conferem (checksum): copie o endereço de novo da MetaMask');
        return error('endereço inválido: precisa começar com 0x e ter mais 40 letras ou números');
      }
      const e = getAddress(t);
      if (e === zeroAddress) return error('endereço zero: ninguém tem a chave dele');
      if (contract && isAddressEqual(e, contract)) return error('é o endereço do próprio contrato, não de um membro');
      const antes = seen.get(e);
      if (antes) return error(`repetido (já está na linha ${antes})`);
      seen.set(e, row);
      valid.push(e);
    });
    return { validos: valid, erros: errors };
  }

  // O RPC público pode estar atrás do nó da MetaMask: espera até 15 s (1 s entre leituras) que ele chegue ao bloco b.
  async function pubReaches(b: bigint): Promise<boolean> {
    for (let i = 0; i <= 15; i++) {
      if (i) await wait(1_000);
      try { if (await pub.getBlockNumber({ cacheTime: 0 }) >= b) return true; } catch { /* nó fora: tenta de novo */ }
    }
    return false;
  }

  async function issueList(contract: Address, members: Address[], uri: string,
    onProgress: (r: IssuanceResult) => void): Promise<IssuanceResult[]> {
    const { w, conta: c } = await walletVerified();
    const out: IssuanceResult[] = [];
    const end = (r: IssuanceResult) => { out.push(r); onProgress(r); };
    // A fila da MetaMask só aparece pelo provedor dela, não pelo RPC público.
    const queue = createPublicClient({ chain, transport: custom(providerCurrent()) });
    const [pending, confirmed] = await Promise.all([
      queue.getTransactionCount({ address: c, blockTag: 'pending' }),
      queue.getTransactionCount({ address: c, blockTag: 'latest' }),
    ]);
    // Saldo e simulação no bloco que a MetaMask já viu (P1): um nó público atrasado devolveria balanceOf 0.
    const b = await queue.getBlockNumber({ cacheTime: 0 });
    const reader: PublicClient<Transport, typeof chain> = await pubReaches(b) ? pub : queue;
    const first = new Map<string, IssuanceResult>();
    let stop: string | undefined;
    for (const entry of members) {
      const member = getAddress(entry);
      // Repetido na lista: nunca gera tx; herda o desfecho da 1ª ocorrência (T02-17).
      const antes = first.get(member);
      if (antes) {
        end(antes.status === 'emitido' || antes.status === 'pulado-ja-tem'
          ? { membro: member, status: 'pulado-ja-tem' }
          : { membro: member, status: antes.status, erro: antes.erro });
        continue;
      }
      const end1 = (r: IssuanceResult) => { first.set(member, r); end(r); };
      if (stop) { end1({ membro: member, status: 'falhou', erro: stop }); continue; }
      let balance: bigint;
      try {
        balance = await reader.readContract({ address: contract, abi: ABI, functionName: 'balanceOf', args: [member], blockNumber: b }) as bigint;
      } catch (e) {
        end1({ membro: member, status: 'falhou', erro: `não deu para ler o saldo do membro: ${translateError(e, network.nome)}` });
        continue;
      }
      if (balance > 0n) { end1({ membro: member, status: 'pulado-ja-tem' }); continue; }
      if (pending > confirmed) { end1({ membro: member, status: 'pendente', erro: MSG_PENDING }); continue; }
      const args = [member, uri] as const;
      try {
        await reader.simulateContract({ address: contract, abi: ABI, functionName: 'safeMint', args, account: c, blockNumber: b });
      } catch (e) {
        end1({ membro: member, status: 'falhou', erro: `a simulação recusou: ${translateError(e, network.nome)}` });
        continue;
      }
      let hash: Hash;
      try {
        hash = await w.writeContract({ address: contract, abi: ABI, functionName: 'safeMint', args, account: c, chain });
      } catch (e) {
        if (hasCode(e, 4001)) { stop = MSG_REFUSED; end1({ membro: member, status: 'falhou', erro: MSG_REFUSED }); continue; }
        end1({ membro: member, status: 'falhou', erro: errorReadable(e).message });
        continue;
      }
      let receipt;
      try {
        receipt = await pub.waitForTransactionReceipt({ hash });
      } catch {
        // Sem recibo não dá para saber se emitiu: nada mais é enviado até ela confirmar.
        stop = 'não enviado: a transação anterior ainda não confirmou';
        end1({ membro: member, status: 'pendente', txHash: hash, erro: MSG_PENDING });
        continue;
      }
      hash = receipt.transactionHash; // acelerada/cancelada na MetaMask: guarda o hash que foi minerado
      if (receipt.status !== 'success') { end1({ membro: member, status: 'falhou', txHash: hash, erro: 'a transação reverteu na blockchain' }); continue; }
      const transfer = parseEventLogs({ abi: ABI, logs: receipt.logs, eventName: 'Transfer' })
        .map(l => ({ endereco: l.address, ...(l.args as unknown as { from: Address; to: Address; tokenId: bigint }) }))
        .find(l => isAddressEqual(l.endereco, contract) && isAddressEqual(l.from, zeroAddress) && isAddressEqual(l.to, member));
      // safeMint sempre emite Transfer: sem ele, a tx confirmada não era o safeMint (cancelada/substituída) (D1).
      end1(transfer
        ? { membro: member, status: 'emitido', tokenId: transfer.tokenId, txHash: hash }
        : { membro: member, status: 'falhou', txHash: hash, erro: MSG_WITHOUT_TRANSFER });
    }
    return out;
  }

  async function readToken(contract: Address, id: bigint): Promise<TokenInfo | null> {
    let owner: Address;
    try {
      owner = await read(contract, 'ownerOf', [id]) as Address;
    } catch (e) {
      if (refusedInContract(e)) return null;
      throw e;
    }
    const optional = async <T>(f: () => Promise<T>, defaults: T) => {
      try { return await f(); } catch (e) { if (isNetwork(e)) throw e; return defaults; }
    };
    const [tokenURI, locked] = await Promise.all([
      optional(() => read(contract, 'tokenURI', [id]) as Promise<string>, ''),
      optional(() => read(contract, 'locked', [id]) as Promise<boolean>, false),
    ]);
    const other = DESTINATIONS_LOCK.find(d => !isAddressEqual(d, owner))!;
    let lock: TokenInfo['trava'];
    try {
      await pub.simulateContract({ address: contract, abi: ABI, functionName: 'transferFrom', args: [owner, other, id], account: owner });
      lock = { reverteu: false };
    } catch (e) {
      if (isNetwork(e)) throw e;
      lock = { reverteu: true, erro: nameOfError(e) };
    }
    return { contrato: contract, id, dono: getAddress(owner), tokenURI, locked, trava: lock };
  }

  async function listTokens(contract: Address) {
    const out: TokenInfo[] = [];
    for (let id = 0n; id < LIMIT_TOKENS; id++) {
      const t = await readToken(contract, id);
      if (!t) break;
      out.push(t);
    }
    return out;
  }

  async function recoverContract(owner: Address) {
    const n = await pub.getTransactionCount({ address: owner });
    const nonces = Array.from({ length: Math.min(n, LIMIT_NONCES) }, (_, i) => n - Math.min(n, LIMIT_NONCES) + i);
    const addresses = nonces.map(nonce => getContractAddress({ from: owner, nonce: BigInt(nonce) }));
    const findings: Address[] = [];
    for (let i = 0; i < addresses.length; i += BLOCK_READING) {
      const block = addresses.slice(i, i + BLOCK_READING);
      const codes = await Promise.all(block.map(address => pub.getCode({ address })));
      block.forEach((a, j) => { if (matchesWithReference(codes[j])) findings.push(a); });
    }
    return findings;
  }

  // Último motivo legível de 'falhou' no Sourcify (a interface só devolve o status).
  let errorSourcify: string | undefined;

  async function verifySourcify(contract: Address): Promise<'verificado' | 'ja-verificado' | 'falhou'> {
    errorSourcify = undefined;
    const failed = (reason: string) => { errorSourcify = reason; return 'falhou' as const; };
    try {
      const a = await loadComplete();
      const submit = () => fetch(`${SOURCIFY}/v2/verify/${network.chainId}/${contract}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          stdJsonInput: a.solcInput, compilerVersion: a.solcVersion, contractIdentifier: `${a.sourceName}:${a.contractName}`,
        }),
      });
      let r = await submit();
      // 429: IP compartilhado (rede da escola). Espera o que o Sourcify pede (teto 65 s) e tenta UMA vez mais.
      if (r.status === 429) {
        await wait(await waitOf429(r));
        r = await submit();
        if (r.status === 429) return failed(MSG_SOURCIFY_BUSY);
      }
      if (r.status === 409) return 'ja-verificado';
      if (r.status !== 202) return failed(`o Sourcify respondeu HTTP ${r.status}`);
      const { verificationId } = await r.json() as { verificationId: string };
      for (let i = 0; i < 30; i++) {
        const job = await (await fetch(`${SOURCIFY}/v2/verify/${verificationId}`)).json() as {
          isJobCompleted: boolean; contract?: { match: string | null }; error?: { customCode: string; message?: string };
        };
        if (job.isJobCompleted) {
          if (job.contract?.match) return 'verificado';
          if (job.error?.customCode === 'already_verified') return 'ja-verificado';
          return failed(`o Sourcify não verificou: ${job.error?.message ?? job.error?.customCode ?? 'sem motivo'}`);
        }
        await wait(2_000);
      }
      return failed('o Sourcify não terminou a verificação em 1 minuto; tente de novo');
    } catch (e) {
      return failed(`sem conexão com o Sourcify (${e instanceof Error ? e.message : String(e)})`);
    }
  }

  function linkRemix() {
    const f = sourceLoaded();
    if (!f) {
      void loadComplete().catch(() => undefined);
      return ''; // ainda carregando: a tela chama no render e não pode quebrar
    }
    const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(f)));
    return `https://remix.ethereum.org/#code=${base64}&version=soljson-v${SOLC_VERSION}.js&evmVersion=${EVM_VERSION}&optimize=false`;
  }

  function linkExplorer(target: Address | Hash, type: 'address' | 'tx' | 'token') {
    return `${network.explorador.replace(/\/+$/, '')}/${type}/${target}`;
  }

  return {
    conectar: connect,
    estimar: estimate,
    publicar: publish,
    checarContrato: checkContract,
    validarEnderecos: validateAddresses,
    async emitir(contract, members, uri, onProgress) {
      // clique duplo na mesma página: a segunda chamada não envia nada
      if (issuing) throw new Error('Já há uma emissão em andamento nesta página. Espere ela terminar.');
      issuing = true;
      try {
        // outra aba da mesma origem (D2): uma emissão por vez no navegador; sem Web Locks, só a trava da página
        const run = () => issueList(contract, members, uri, onProgress);
        const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
        return await (locks ? locks.request('espm-emitir', run) : run());
      } finally { issuing = false; }
    },
    lerToken: readToken,
    listarTokens: listTokens,
    recuperarContratos: recoverContract,
    reconhecido: async contract => matchesWithReference(await pub.getCode({ address: contract })),
    verificarSourcify: verifySourcify,
    linkRemix,
    linkExplorador: linkExplorer,
    ultimoErroSourcify: () => errorSourcify,
    retomar: resume,
  };
}
