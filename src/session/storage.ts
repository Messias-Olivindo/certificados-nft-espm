import type { Field } from '../contracts/certificate';
import type { Session } from '../contracts/session';
import type { Connection, Address, IssuanceResult, IssuanceStatus } from '../contracts/types';

export const KEY_SESSION = 'espm.sessao.v1';

// Constante única: a sessão vazia tem sempre a mesma referência (useSyncExternalStore exige).
const EMPTY = Object.freeze({ resultados: Object.freeze([]) }) as unknown as Session;

// ---------- formato: tudo que não bate vira sessão vazia, nunca erro ----------
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isAddress = (v: unknown): v is Address => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);
const isDigits = (v: unknown): v is string => typeof v === 'string' && /^\d+$/.test(v);
const isText = (v: unknown): v is string => typeof v === 'string';
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const STATUS: readonly unknown[] = ['emitido', 'pulado-ja-tem', 'falhou', 'pendente'];

function require(ok: boolean): asserts ok {
  if (!ok) throw new Error('formato');
}

function readConnection(v: unknown): Connection {
  require(isObj(v) && isAddress(v.conta) && Number.isInteger(v.chainId) && isDigits(v.saldoWei));
  return { conta: v.conta, chainId: v.chainId as number, saldoWei: BigInt(v.saldoWei) };
}

function readArtwork(v: unknown): NonNullable<Session['arte']> {
  require(isObj(v) && isText(v.cidArte) && isText(v.cidJson) && (v.origem === 'gerada' || v.origem === 'colada') && typeof v.conferida === 'boolean');
  return { cidArte: v.cidArte, cidJson: v.cidJson, origem: v.origem, conferida: v.conferida };
}

function readField(v: unknown): Field {
  require(
    isObj(v) && isText(v.id) && isText(v.rotulo) && isText(v.valor) && typeof v.naImagem === 'boolean' &&
      isNumber(v.x) && isNumber(v.y) && (v.tamanho === 'P' || v.tamanho === 'M' || v.tamanho === 'G') &&
      (v.cor === 'clara' || v.cor === 'escura'),
  );
  return { id: v.id, rotulo: v.rotulo, valor: v.valor, naImagem: v.naImagem, x: v.x, y: v.y, tamanho: v.tamanho, cor: v.cor };
}

function readResult(v: unknown): IssuanceResult {
  require(isObj(v) && isAddress(v.membro) && STATUS.includes(v.status));
  require(v.tokenId === undefined || isDigits(v.tokenId));
  require(v.txHash === undefined || (isText(v.txHash) && /^0x[0-9a-fA-F]+$/.test(v.txHash)));
  require(v.erro === undefined || isText(v.erro));
  const r: IssuanceResult = { membro: v.membro, status: v.status as IssuanceStatus };
  if (v.tokenId !== undefined) r.tokenId = BigInt(v.tokenId as string);
  if (v.txHash !== undefined) r.txHash = v.txHash as IssuanceResult['txHash'];
  if (v.erro !== undefined) r.erro = v.erro as string;
  return r;
}

/** Nunca lança. bigint (saldoWei, tokenId) sai como texto decimal. */
export function serialize(s: Session): string {
  try {
    return JSON.stringify(s, (_, v: unknown) => (typeof v === 'bigint' ? v.toString() : v));
  } catch {
    return JSON.stringify(EMPTY);
  }
}

/** Nunca lança. JSON ruim, formato antigo ou qualquer campo fora do formato = sessão vazia. */
export function deserialize(raw: string | null): Session {
  if (raw === null) return EMPTY;
  try {
    const o: unknown = JSON.parse(raw);
    require(isObj(o) && Array.isArray(o.resultados));
    const s: Session = { resultados: o.resultados.map(readResult) };
    if (o.conexao !== undefined) s.conexao = readConnection(o.conexao);
    if (o.arte !== undefined) s.arte = readArtwork(o.arte);
    if (o.campos !== undefined) {
      require(Array.isArray(o.campos));
      s.campos = o.campos.map(readField);
    }
    if (o.contrato !== undefined) {
      require(isAddress(o.contrato));
      s.contrato = o.contrato;
    }
    return s;
  } catch {
    return EMPTY;
  }
}

// ---------- loja em memória sobre o localStorage ----------
let cache: { raw: string | null; sessao: Session } | null = null;
// Se o setItem falhar (cota, navegador bloqueando), a sessão segue só aqui até o texto no localStorage mudar.
let onlyMemory: { base: string | null; sessao: Session } | null = null;
const listeners = new Set<() => void>();

function readRaw(): string | null {
  try {
    return localStorage.getItem(KEY_SESSION);
  } catch {
    return null;
  }
}

/** Mesma referência enquanto o texto guardado não mudar. Sempre relê o localStorage. */
export function readSession(): Session {
  const raw = readRaw();
  if (onlyMemory) {
    if (onlyMemory.base === raw) return onlyMemory.sessao;
    onlyMemory = null; // outra aba (ou o aluno) mexeu no armazenamento: vale o que está lá
  }
  if (!cache || cache.raw !== raw) cache = { raw, sessao: deserialize(raw) };
  return cache.sessao;
}

function notify() {
  listeners.forEach((f) => f());
}

/** `{...atual, ...parcial}`; chave `undefined` apaga o campo. Não lança. */
export function save(partial: Partial<Session>): void {
  const current = readSession();
  const text = serialize({ ...current, ...partial, resultados: partial.resultados ?? current.resultados });
  const base = readRaw();
  try {
    localStorage.setItem(KEY_SESSION, text);
    onlyMemory = null;
  } catch {
    onlyMemory = { base, sessao: deserialize(text) };
  }
  notify();
}

/** Contrato novo: os resultados são do contrato antigo, então só ficam se o endereço é o mesmo. */
export function saveContract(c: Address): void {
  const current = readSession();
  save({ contrato: c, resultados: current.contrato?.toLowerCase() === c.toLowerCase() ? current.resultados : [] });
}

export function clearSession(): void {
  onlyMemory = null;
  try {
    localStorage.removeItem(KEY_SESSION);
  } catch {
    onlyMemory = { base: readRaw(), sessao: EMPTY }; // não conseguiu apagar: ao menos esta aba começa limpa
  }
  notify();
}

const onChangeOtherTab = (e: StorageEvent) => {
  if (e.key === null || e.key === KEY_SESSION) notify();
};

export function sign(cb: () => void): () => void {
  listeners.add(cb);
  if (listeners.size === 1) window.addEventListener('storage', onChangeOtherTab);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) window.removeEventListener('storage', onChangeOtherTab);
  };
}
