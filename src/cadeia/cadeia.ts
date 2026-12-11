import {
  BaseError, ContractFunctionRevertedError, ContractFunctionZeroDataError, HttpRequestError, TimeoutError,
  createPublicClient, createWalletClient, custom, defineChain, encodeDeployData, fallback, getAddress,
  getContractAddress, http, isAddress, isAddressEqual, parseEventLogs, toHex, zeroAddress,
  type EIP1193Provider, type PublicClient, type Transport,
} from 'viem';
import type {
  Cadeia, ChecagemContrato, Endereco, Hash, Rede, ResultadoEmissao, TokenInfo, ValidacaoEnderecos,
} from '../contracts/tipos';
import { ABI, EVM_VERSAO, SOLC_VERSAO, bateComReferencia, carregarCompleto, fonteCarregada } from './referencia';

// Doc oficial da API v2 (medida 10/12): https://sourcify.dev/server/api-docs/swagger.json
// POST /v2/verify/{chainId}/{address} → 202 {verificationId} | 409 already_verified; GET /v2/verify/{id} → {isJobCompleted, contract.match, error}
const SOURCIFY = 'https://sourcify.dev/server';
// shortcut: gás fixo por emissão; medido 190.750 no anvil --hardfork osaka (Sepolia), teste c confere; suba se mudar o contrato
export const GAS_POR_EMISSAO = 250_000n;
const LIMITE_TOKENS = 500n;
// shortcut: só os 200 nonces mais recentes da conta; carteira com mais de 200 tx depois do deploy não acha o contrato (aí: varrer logs)
const LIMITE_NONCES = 200;
const BLOCO_LEITURA = 20;
const DESTINOS_TRAVA: Endereco[] = ['0x000000000000000000000000000000000000dEaD', '0x000000000000000000000000000000000000bEEF'];

export const MSG_PENDENTE = 'há uma transação pendente na MetaMask; espere ela confirmar';
export const MSG_RECUSADO = 'não enviado: recusado na MetaMask';
export const MSG_SEM_TRANSFER = 'a transação confirmou mas não emitiu (cancelada ou substituída na MetaMask?)';

const espera = (ms: number) => new Promise(r => setTimeout(r, ms));

export const MSG_SOURCIFY_OCUPADO = 'Sourcify ocupado (limite de pedidos); tente de novo em 1 minuto';

/** Quanto esperar depois de um 429: header Retry-After ou retryAfterSeconds do corpo; padrão 60 s, teto 65 s. */
async function esperaDo429(r: Response): Promise<number> {
  let s = Number(r.headers.get('retry-after'));
  if (!(s > 0)) {
    try { s = Number((await r.json() as { retryAfterSeconds?: unknown }).retryAfterSeconds); } catch { s = NaN; }
  }
  return Math.min(s > 0 ? s : 60, 65) * 1_000;
}

function temCodigo(e: unknown, codigo: number): boolean {
  let x: unknown = e;
  for (let i = 0; x && i < 10; i++) {
    if ((x as { code?: unknown }).code === codigo) return true;
    x = (x as { cause?: unknown }).cause;
  }
  return false;
}

const ehRede = (e: unknown) =>
  e instanceof BaseError && !!e.walk(x => x instanceof HttpRequestError || x instanceof TimeoutError);

const reversao = (e: unknown) =>
  e instanceof BaseError ? e.walk(x => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null : null;

/** O contrato respondeu "não" (reverteu ou não tem a função). Erro de rede não conta. */
const recusouNoContrato = (e: unknown) =>
  !!reversao(e) || (e instanceof BaseError && !!e.walk(x => x instanceof ContractFunctionZeroDataError));

/** Nome do erro customizado se o ABI tiver, senão o seletor 0x........ */
function nomeDoErro(e: unknown): string {
  const r = reversao(e);
  if (!r) return e instanceof BaseError ? e.shortMessage : String(e);
  if (r.data && r.data.errorName !== 'Error') return r.data.errorName;
  return r.reason ?? r.signature ?? r.raw?.slice(0, 10) ?? 'reverteu sem motivo';
}

export const MSG_NAO_ACEITA = 'este endereço não aceita certificados (é um contrato ou conta especial)';

/** Motivo em português para a tela: sem URL, JSON do pedido nem hex cru (T02-33/19/14-16). */
export function traduzirErro(e: unknown, nomeRede: string): string {
  if (ehRede(e)) return `não deu para falar com a rede ${nomeRede}; tente de novo`;
  const nome = nomeDoErro(e);
  if (nome === 'ERC721InvalidReceiver') return MSG_NAO_ACEITA;
  return nome.startsWith('0x') ? 'o contrato recusou sem dizer o motivo' : nome;
}

// retomar: depois de recarregar a página, a sessão reconfirmou a conta sem pop-up; a cadeia passa a usá-la sem pedir eth_requestAccounts.
// Assinar continua passando por carteiraConferida (conta e rede da MetaMask na hora).
export type CadeiaReal = Cadeia & { ultimoErroSourcify(): string | undefined; retomar(conta: Endereco): void };

export function criarCadeia(rede: Rede, provedor?: EIP1193Provider): CadeiaReal {
  const chain = defineChain({
    id: rede.chainId,
    name: rede.nome,
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    rpcUrls: { default: { http: rede.rpcs } },
    blockExplorers: { default: { name: 'Explorador', url: rede.explorador } },
  });
  // retryCount 0 no http: RPC fora do ar passa direto para o próximo (o fallback refaz a lista inteira);
  // teto de 8 s por RPC: um pendurado não segura a tela (T02-33)
  const pub = createPublicClient({
    chain, transport: fallback(rede.rpcs.map(u => http(u, { retryCount: 0, timeout: 8_000 }))), pollingInterval: 1_000,
  });
  const msgRede = `A MetaMask está em outra rede. Este site só funciona na ${rede.nome}: aceite a troca de rede na MetaMask e clique em conectar de novo.`;
  let conta: Endereco | undefined;
  let emitindo = false;

  function provedorAtual(): EIP1193Provider {
    const p = provedor ?? (globalThis as { ethereum?: EIP1193Provider }).ethereum;
    if (!p) throw new Error('Não achei a MetaMask neste navegador. Use o computador com a extensão MetaMask instalada (como na aula) e recarregue a página.');
    return p;
  }
  // O viem tira o chainId do eth_sendTransaction de conta JSON-RPC; ele volta aqui, e a MetaMask recusa a tx
  // se a rede dela for outra (desenho §5).
  const carteira = () => {
    const p = provedorAtual();
    return createWalletClient({
      chain,
      transport: custom({
        request: ({ method, params }) => p.request({
          method,
          params: method === 'eth_sendTransaction' ? [{ ...params[0], chainId: toHex(rede.chainId) }] : params,
        } as Parameters<EIP1193Provider['request']>[0]),
      }),
    });
  };

  function erroLegivel(e: unknown): Error {
    if (temCodigo(e, 4001)) return new Error('Você recusou na MetaMask. Nada foi enviado.');
    if (ehRede(e)) return new Error(traduzirErro(e, rede.nome));
    const texto = e instanceof BaseError ? e.shortMessage : String(e);
    if (/insufficient funds/i.test(e instanceof BaseError ? e.message : texto)) {
      return new Error(`Saldo insuficiente na carteira. Pegue ETH de teste no faucet: ${rede.faucet}`);
    }
    return new Error(texto);
  }

  function exigirConta(): Endereco {
    if (!conta) throw new Error('Conecte a MetaMask primeiro.');
    return conta;
  }

  // Antes de assinar: a MetaMask ainda está na mesma conta e na rede da entrada.
  async function carteiraConferida() {
    const c = exigirConta();
    const w = carteira();
    const [atual] = await w.getAddresses();
    if (!atual || !isAddressEqual(atual, c)) throw new Error('A conta da MetaMask mudou desde que você conectou. Clique em conectar de novo.');
    if ((await w.getChainId()) !== rede.chainId) throw new Error(msgRede);
    return { w, conta: c };
  }

  const ler = (contrato: Endereco, functionName: string, args: readonly unknown[] = []) =>
    pub.readContract({ address: contrato, abi: ABI, functionName, args });

  async function conectar() {
    const w = carteira();
    let contas: Endereco[];
    try {
      contas = await w.requestAddresses();
    } catch (e) {
      if (temCodigo(e, 4001)) throw new Error('Você recusou a conexão na MetaMask. Clique em conectar de novo e aceite.', { cause: e });
      if (temCodigo(e, -32002)) throw new Error('A MetaMask já tem um pedido aberto: clique no ícone da MetaMask no navegador e responda.', { cause: e });
      throw erroLegivel(e);
    }
    if (!contas.length) throw new Error('A MetaMask não liberou nenhuma conta. Desbloqueie a MetaMask e tente de novo.');
    if ((await w.getChainId()) !== rede.chainId) {
      try {
        await w.switchChain({ id: rede.chainId });
      } catch (e) {
        if (!temCodigo(e, 4902)) throw new Error(msgRede, { cause: e });
        try { await w.addChain({ chain }); } catch { throw new Error(msgRede); }
      }
      if ((await w.getChainId()) !== rede.chainId) throw new Error(msgRede);
    }
    conta = getAddress(contas[0]);
    void carregarCompleto().catch(() => undefined); // telas 3-5 vêm depois; a pública não conecta
    return { conta, chainId: rede.chainId, saldoWei: await pub.getBalance({ address: conta }) };
  }

  function retomar(c: Endereco) {
    conta = getAddress(c);
    void carregarCompleto().catch(() => undefined);
  }

  async function estimar(acao: 'publicar' | { emitir: number }) {
    const c = exigirConta();
    const [precoGas, saldo] = await Promise.all([pub.getGasPrice(), pub.getBalance({ address: c })]);
    let gas = GAS_POR_EMISSAO * BigInt(acao === 'publicar' ? 0 : acao.emitir);
    if (acao === 'publicar') {
      const { bytecode } = await carregarCompleto();
      gas = await pub.estimateGas({ account: c, data: encodeDeployData({ abi: ABI, bytecode, args: [c] }) });
    }
    const custoWei = gas * precoGas;
    return { custoWei, faltaWei: custoWei > saldo ? custoWei - saldo : 0n };
  }

  async function publicar() {
    const { w, conta: c } = await carteiraConferida();
    const { bytecode } = await carregarCompleto();
    let hash: Hash;
    try {
      // initialOwner = conta conectada, sem campo editável (red team A4.3)
      hash = await w.deployContract({ abi: ABI, bytecode, args: [c], account: c, chain });
    } catch (e) {
      throw erroLegivel(e);
    }
    const r = await pub.waitForTransactionReceipt({ hash });
    if (r.status !== 'success' || !r.contractAddress) {
      throw new Error(`A publicação foi enviada mas falhou na blockchain. Veja no explorador: ${linkExplorador(hash, 'tx')}`);
    }
    return { contrato: getAddress(r.contractAddress), txHash: hash };
  }

  async function checarContrato(contrato: Endereco): Promise<ChecagemContrato> {
    const c = exigirConta();
    const codigo = await pub.getCode({ address: contrato });
    const reconhecido = bateComReferencia(codigo);
    const falha = (motivo: string) => ({ ok: false, reconhecido, motivo });
    if (!codigo || codigo === '0x') {
      return falha(`Não há contrato neste endereço na ${rede.nome}. Confira se copiou o endereço certo.`);
    }
    const tentar = async <T>(f: () => Promise<T>): Promise<T | undefined> => {
      // lixo no endereço (opcode inválido etc.) também é "não tem a função"; só erro de rede sobe (T02-38)
      try { return await f(); } catch (e) { if (ehRede(e)) throw e; return undefined; }
    };
    const dono = await tentar(() => ler(contrato, 'owner') as Promise<Endereco>);
    if (!dono) return falha('Este contrato não tem a função owner() do padrão da aula: publique o de referência.');
    if (!isAddressEqual(dono, c)) {
      return falha(`A carteira conectada não é a dona deste contrato (a dona termina em ${dono.slice(-4)}). Conecte a carteira que publicou o contrato ou publique um novo.`);
    }
    if (!(await tentar(() => ler(contrato, 'supportsInterface', ['0xb45a3c0e'])))) {
      return falha('Este contrato não tem a trava de intransferível (EIP-5192) do padrão da aula: publique o de referência.');
    }
    const mint = await tentar(() => pub.simulateContract({
      address: contrato, abi: ABI, functionName: 'safeMint', args: [c, 'ipfs://teste'], account: c,
    }));
    if (!mint) return falha('Este contrato não tem a função de emitir do padrão da aula: publique o de referência.');
    return { ok: true, reconhecido };
  }

  function validarEnderecos(texto: string, contrato?: Endereco): ValidacaoEnderecos {
    const validos: Endereco[] = [];
    const erros: ValidacaoEnderecos['erros'] = [];
    const vistos = new Map<string, number>();
    texto.split(/\r?\n/).forEach((bruto, i) => {
      const t = bruto.trim();
      const linha = i + 1;
      if (!t) return;
      const erro = (motivo: string) => erros.push({ linha, texto: t, motivo });
      if (!isAddress(t)) {
        if (t.startsWith('0X')) return erro('endereço deve começar com 0x minúsculo');
        if (isAddress(t.toLowerCase())) return erro('as maiúsculas e minúsculas não conferem (checksum): copie o endereço de novo da MetaMask');
        return erro('endereço inválido: precisa começar com 0x e ter mais 40 letras ou números');
      }
      const e = getAddress(t);
      if (e === zeroAddress) return erro('endereço zero: ninguém tem a chave dele');
      if (contrato && isAddressEqual(e, contrato)) return erro('é o endereço do próprio contrato, não de um membro');
      const antes = vistos.get(e);
      if (antes) return erro(`repetido (já está na linha ${antes})`);
      vistos.set(e, linha);
      validos.push(e);
    });
    return { validos, erros };
  }

  // O RPC público pode estar atrás do nó da MetaMask: espera até 15 s (1 s entre leituras) que ele chegue ao bloco b.
  async function pubAlcanca(b: bigint): Promise<boolean> {
    for (let i = 0; i <= 15; i++) {
      if (i) await espera(1_000);
      try { if (await pub.getBlockNumber({ cacheTime: 0 }) >= b) return true; } catch { /* nó fora: tenta de novo */ }
    }
    return false;
  }

  async function emitirLista(contrato: Endereco, membros: Endereco[], uri: string,
    aoProgredir: (r: ResultadoEmissao) => void): Promise<ResultadoEmissao[]> {
    const { w, conta: c } = await carteiraConferida();
    const out: ResultadoEmissao[] = [];
    const fim = (r: ResultadoEmissao) => { out.push(r); aoProgredir(r); };
    // A fila da MetaMask só aparece pelo provedor dela, não pelo RPC público.
    const fila = createPublicClient({ chain, transport: custom(provedorAtual()) });
    const [pendente, confirmado] = await Promise.all([
      fila.getTransactionCount({ address: c, blockTag: 'pending' }),
      fila.getTransactionCount({ address: c, blockTag: 'latest' }),
    ]);
    // Saldo e simulação no bloco que a MetaMask já viu (P1): um nó público atrasado devolveria balanceOf 0.
    const b = await fila.getBlockNumber({ cacheTime: 0 });
    const leitor: PublicClient<Transport, typeof chain> = await pubAlcanca(b) ? pub : fila;
    const primeiro = new Map<string, ResultadoEmissao>();
    let parar: string | undefined;
    for (const entrada of membros) {
      const membro = getAddress(entrada);
      // Repetido na lista: nunca gera tx; herda o desfecho da 1ª ocorrência (T02-17).
      const antes = primeiro.get(membro);
      if (antes) {
        fim(antes.status === 'emitido' || antes.status === 'pulado-ja-tem'
          ? { membro, status: 'pulado-ja-tem' }
          : { membro, status: antes.status, erro: antes.erro });
        continue;
      }
      const fim1 = (r: ResultadoEmissao) => { primeiro.set(membro, r); fim(r); };
      if (parar) { fim1({ membro, status: 'falhou', erro: parar }); continue; }
      let saldo: bigint;
      try {
        saldo = await leitor.readContract({ address: contrato, abi: ABI, functionName: 'balanceOf', args: [membro], blockNumber: b }) as bigint;
      } catch (e) {
        fim1({ membro, status: 'falhou', erro: `não deu para ler o saldo do membro: ${traduzirErro(e, rede.nome)}` });
        continue;
      }
      if (saldo > 0n) { fim1({ membro, status: 'pulado-ja-tem' }); continue; }
      if (pendente > confirmado) { fim1({ membro, status: 'pendente', erro: MSG_PENDENTE }); continue; }
      const args = [membro, uri] as const;
      try {
        await leitor.simulateContract({ address: contrato, abi: ABI, functionName: 'safeMint', args, account: c, blockNumber: b });
      } catch (e) {
        fim1({ membro, status: 'falhou', erro: `a simulação recusou: ${traduzirErro(e, rede.nome)}` });
        continue;
      }
      let hash: Hash;
      try {
        hash = await w.writeContract({ address: contrato, abi: ABI, functionName: 'safeMint', args, account: c, chain });
      } catch (e) {
        if (temCodigo(e, 4001)) { parar = MSG_RECUSADO; fim1({ membro, status: 'falhou', erro: MSG_RECUSADO }); continue; }
        fim1({ membro, status: 'falhou', erro: erroLegivel(e).message });
        continue;
      }
      let recibo;
      try {
        recibo = await pub.waitForTransactionReceipt({ hash });
      } catch {
        // Sem recibo não dá para saber se emitiu: nada mais é enviado até ela confirmar.
        parar = 'não enviado: a transação anterior ainda não confirmou';
        fim1({ membro, status: 'pendente', txHash: hash, erro: MSG_PENDENTE });
        continue;
      }
      hash = recibo.transactionHash; // acelerada/cancelada na MetaMask: guarda o hash que foi minerado
      if (recibo.status !== 'success') { fim1({ membro, status: 'falhou', txHash: hash, erro: 'a transação reverteu na blockchain' }); continue; }
      const transfer = parseEventLogs({ abi: ABI, logs: recibo.logs, eventName: 'Transfer' })
        .map(l => ({ endereco: l.address, ...(l.args as unknown as { from: Endereco; to: Endereco; tokenId: bigint }) }))
        .find(l => isAddressEqual(l.endereco, contrato) && isAddressEqual(l.from, zeroAddress) && isAddressEqual(l.to, membro));
      // safeMint sempre emite Transfer: sem ele, a tx confirmada não era o safeMint (cancelada/substituída) (D1).
      fim1(transfer
        ? { membro, status: 'emitido', tokenId: transfer.tokenId, txHash: hash }
        : { membro, status: 'falhou', txHash: hash, erro: MSG_SEM_TRANSFER });
    }
    return out;
  }

  async function lerToken(contrato: Endereco, id: bigint): Promise<TokenInfo | null> {
    let dono: Endereco;
    try {
      dono = await ler(contrato, 'ownerOf', [id]) as Endereco;
    } catch (e) {
      if (recusouNoContrato(e)) return null;
      throw e;
    }
    const opcional = async <T>(f: () => Promise<T>, padrao: T) => {
      try { return await f(); } catch (e) { if (ehRede(e)) throw e; return padrao; }
    };
    const [tokenURI, locked] = await Promise.all([
      opcional(() => ler(contrato, 'tokenURI', [id]) as Promise<string>, ''),
      opcional(() => ler(contrato, 'locked', [id]) as Promise<boolean>, false),
    ]);
    const outro = DESTINOS_TRAVA.find(d => !isAddressEqual(d, dono))!;
    let trava: TokenInfo['trava'];
    try {
      await pub.simulateContract({ address: contrato, abi: ABI, functionName: 'transferFrom', args: [dono, outro, id], account: dono });
      trava = { reverteu: false };
    } catch (e) {
      if (ehRede(e)) throw e;
      trava = { reverteu: true, erro: nomeDoErro(e) };
    }
    return { contrato, id, dono: getAddress(dono), tokenURI, locked, trava };
  }

  async function listarTokens(contrato: Endereco) {
    const out: TokenInfo[] = [];
    for (let id = 0n; id < LIMITE_TOKENS; id++) {
      const t = await lerToken(contrato, id);
      if (!t) break;
      out.push(t);
    }
    return out;
  }

  async function recuperarContratos(dono: Endereco) {
    const n = await pub.getTransactionCount({ address: dono });
    const nonces = Array.from({ length: Math.min(n, LIMITE_NONCES) }, (_, i) => n - Math.min(n, LIMITE_NONCES) + i);
    const enderecos = nonces.map(nonce => getContractAddress({ from: dono, nonce: BigInt(nonce) }));
    const achados: Endereco[] = [];
    for (let i = 0; i < enderecos.length; i += BLOCO_LEITURA) {
      const bloco = enderecos.slice(i, i + BLOCO_LEITURA);
      const codigos = await Promise.all(bloco.map(address => pub.getCode({ address })));
      bloco.forEach((a, j) => { if (bateComReferencia(codigos[j])) achados.push(a); });
    }
    return achados;
  }

  // Último motivo legível de 'falhou' no Sourcify (a interface só devolve o status).
  let erroSourcify: string | undefined;

  async function verificarSourcify(contrato: Endereco): Promise<'verificado' | 'ja-verificado' | 'falhou'> {
    erroSourcify = undefined;
    const falhou = (motivo: string) => { erroSourcify = motivo; return 'falhou' as const; };
    try {
      const a = await carregarCompleto();
      const enviar = () => fetch(`${SOURCIFY}/v2/verify/${rede.chainId}/${contrato}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          stdJsonInput: a.solcInput, compilerVersion: a.solcVersion, contractIdentifier: `${a.sourceName}:${a.contractName}`,
        }),
      });
      let r = await enviar();
      // 429: IP compartilhado (rede da escola). Espera o que o Sourcify pede (teto 65 s) e tenta UMA vez mais.
      if (r.status === 429) {
        await espera(await esperaDo429(r));
        r = await enviar();
        if (r.status === 429) return falhou(MSG_SOURCIFY_OCUPADO);
      }
      if (r.status === 409) return 'ja-verificado';
      if (r.status !== 202) return falhou(`o Sourcify respondeu HTTP ${r.status}`);
      const { verificationId } = await r.json() as { verificationId: string };
      for (let i = 0; i < 30; i++) {
        const job = await (await fetch(`${SOURCIFY}/v2/verify/${verificationId}`)).json() as {
          isJobCompleted: boolean; contract?: { match: string | null }; error?: { customCode: string; message?: string };
        };
        if (job.isJobCompleted) {
          if (job.contract?.match) return 'verificado';
          if (job.error?.customCode === 'already_verified') return 'ja-verificado';
          return falhou(`o Sourcify não verificou: ${job.error?.message ?? job.error?.customCode ?? 'sem motivo'}`);
        }
        await espera(2_000);
      }
      return falhou('o Sourcify não terminou a verificação em 1 minuto; tente de novo');
    } catch (e) {
      return falhou(`sem conexão com o Sourcify (${e instanceof Error ? e.message : String(e)})`);
    }
  }

  function linkRemix() {
    const f = fonteCarregada();
    if (!f) {
      void carregarCompleto().catch(() => undefined);
      return ''; // ainda carregando: a tela chama no render e não pode quebrar
    }
    const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(f)));
    return `https://remix.ethereum.org/#code=${base64}&version=soljson-v${SOLC_VERSAO}.js&evmVersion=${EVM_VERSAO}&optimize=false`;
  }

  function linkExplorador(alvo: Endereco | Hash, tipo: 'address' | 'tx' | 'token') {
    return `${rede.explorador.replace(/\/+$/, '')}/${tipo}/${alvo}`;
  }

  return {
    conectar,
    estimar,
    publicar,
    checarContrato,
    validarEnderecos,
    async emitir(contrato, membros, uri, aoProgredir) {
      // clique duplo na mesma página: a segunda chamada não envia nada
      if (emitindo) throw new Error('Já há uma emissão em andamento nesta página. Espere ela terminar.');
      emitindo = true;
      try {
        // outra aba da mesma origem (D2): uma emissão por vez no navegador; sem Web Locks, só a trava da página
        const rodar = () => emitirLista(contrato, membros, uri, aoProgredir);
        const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
        return await (locks ? locks.request('espm-emitir', rodar) : rodar());
      } finally { emitindo = false; }
    },
    lerToken,
    listarTokens,
    recuperarContratos,
    reconhecido: async contrato => bateComReferencia(await pub.getCode({ address: contrato })),
    verificarSourcify,
    linkRemix,
    linkExplorador,
    ultimoErroSourcify: () => erroSourcify,
    retomar,
  };
}
