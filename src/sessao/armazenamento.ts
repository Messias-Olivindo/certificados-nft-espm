import type { Campo } from '../contracts/certificado';
import type { Sessao } from '../contracts/sessao';
import type { Conexao, Endereco, ResultadoEmissao, StatusEmissao } from '../contracts/tipos';

export const CHAVE_SESSAO = 'espm.sessao.v1';

// Constante única: a sessão vazia tem sempre a mesma referência (useSyncExternalStore exige).
const VAZIA = Object.freeze({ resultados: Object.freeze([]) }) as unknown as Sessao;

// ---------- formato: tudo que não bate vira sessão vazia, nunca erro ----------
type Obj = Record<string, unknown>;
const ehObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const ehEndereco = (v: unknown): v is Endereco => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v);
const ehDigitos = (v: unknown): v is string => typeof v === 'string' && /^\d+$/.test(v);
const ehTexto = (v: unknown): v is string => typeof v === 'string';
const ehNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const STATUS: readonly unknown[] = ['emitido', 'pulado-ja-tem', 'falhou', 'pendente'];

function exigir(ok: boolean): asserts ok {
  if (!ok) throw new Error('formato');
}

function lerConexao(v: unknown): Conexao {
  exigir(ehObj(v) && ehEndereco(v.conta) && Number.isInteger(v.chainId) && ehDigitos(v.saldoWei));
  return { conta: v.conta, chainId: v.chainId as number, saldoWei: BigInt(v.saldoWei) };
}

function lerArte(v: unknown): NonNullable<Sessao['arte']> {
  exigir(ehObj(v) && ehTexto(v.cidArte) && ehTexto(v.cidJson) && (v.origem === 'gerada' || v.origem === 'colada') && typeof v.conferida === 'boolean');
  return { cidArte: v.cidArte, cidJson: v.cidJson, origem: v.origem, conferida: v.conferida };
}

function lerCampo(v: unknown): Campo {
  exigir(
    ehObj(v) && ehTexto(v.id) && ehTexto(v.rotulo) && ehTexto(v.valor) && typeof v.naImagem === 'boolean' &&
      ehNumero(v.x) && ehNumero(v.y) && (v.tamanho === 'P' || v.tamanho === 'M' || v.tamanho === 'G') &&
      (v.cor === 'clara' || v.cor === 'escura'),
  );
  return { id: v.id, rotulo: v.rotulo, valor: v.valor, naImagem: v.naImagem, x: v.x, y: v.y, tamanho: v.tamanho, cor: v.cor };
}

function lerResultado(v: unknown): ResultadoEmissao {
  exigir(ehObj(v) && ehEndereco(v.membro) && STATUS.includes(v.status));
  exigir(v.tokenId === undefined || ehDigitos(v.tokenId));
  exigir(v.txHash === undefined || (ehTexto(v.txHash) && /^0x[0-9a-fA-F]+$/.test(v.txHash)));
  exigir(v.erro === undefined || ehTexto(v.erro));
  const r: ResultadoEmissao = { membro: v.membro, status: v.status as StatusEmissao };
  if (v.tokenId !== undefined) r.tokenId = BigInt(v.tokenId as string);
  if (v.txHash !== undefined) r.txHash = v.txHash as ResultadoEmissao['txHash'];
  if (v.erro !== undefined) r.erro = v.erro as string;
  return r;
}

/** Nunca lança. bigint (saldoWei, tokenId) sai como texto decimal. */
export function serializar(s: Sessao): string {
  try {
    return JSON.stringify(s, (_, v: unknown) => (typeof v === 'bigint' ? v.toString() : v));
  } catch {
    return JSON.stringify(VAZIA);
  }
}

/** Nunca lança. JSON ruim, formato antigo ou qualquer campo fora do formato = sessão vazia. */
export function desserializar(raw: string | null): Sessao {
  if (raw === null) return VAZIA;
  try {
    const o: unknown = JSON.parse(raw);
    exigir(ehObj(o) && Array.isArray(o.resultados));
    const s: Sessao = { resultados: o.resultados.map(lerResultado) };
    if (o.conexao !== undefined) s.conexao = lerConexao(o.conexao);
    if (o.arte !== undefined) s.arte = lerArte(o.arte);
    if (o.campos !== undefined) {
      exigir(Array.isArray(o.campos));
      s.campos = o.campos.map(lerCampo);
    }
    if (o.contrato !== undefined) {
      exigir(ehEndereco(o.contrato));
      s.contrato = o.contrato;
    }
    return s;
  } catch {
    return VAZIA;
  }
}

// ---------- loja em memória sobre o localStorage ----------
let cache: { raw: string | null; sessao: Sessao } | null = null;
// Se o setItem falhar (cota, navegador bloqueando), a sessão segue só aqui até o texto no localStorage mudar.
let soMemoria: { base: string | null; sessao: Sessao } | null = null;
const ouvintes = new Set<() => void>();

function lerCru(): string | null {
  try {
    return localStorage.getItem(CHAVE_SESSAO);
  } catch {
    return null;
  }
}

/** Mesma referência enquanto o texto guardado não mudar. Sempre relê o localStorage. */
export function lerSessao(): Sessao {
  const raw = lerCru();
  if (soMemoria) {
    if (soMemoria.base === raw) return soMemoria.sessao;
    soMemoria = null; // outra aba (ou o aluno) mexeu no armazenamento: vale o que está lá
  }
  if (!cache || cache.raw !== raw) cache = { raw, sessao: desserializar(raw) };
  return cache.sessao;
}

function notificar() {
  ouvintes.forEach((f) => f());
}

/** `{...atual, ...parcial}`; chave `undefined` apaga o campo. Não lança. */
export function gravar(parcial: Partial<Sessao>): void {
  const atual = lerSessao();
  const texto = serializar({ ...atual, ...parcial, resultados: parcial.resultados ?? atual.resultados });
  const base = lerCru();
  try {
    localStorage.setItem(CHAVE_SESSAO, texto);
    soMemoria = null;
  } catch {
    soMemoria = { base, sessao: desserializar(texto) };
  }
  notificar();
}

/** Contrato novo: os resultados são do contrato antigo, então só ficam se o endereço é o mesmo. */
export function gravarContrato(c: Endereco): void {
  const atual = lerSessao();
  gravar({ contrato: c, resultados: atual.contrato?.toLowerCase() === c.toLowerCase() ? atual.resultados : [] });
}

export function limparSessao(): void {
  soMemoria = null;
  try {
    localStorage.removeItem(CHAVE_SESSAO);
  } catch {
    soMemoria = { base: lerCru(), sessao: VAZIA }; // não conseguiu apagar: ao menos esta aba começa limpa
  }
  notificar();
}

const aoMudarOutraAba = (e: StorageEvent) => {
  if (e.key === null || e.key === CHAVE_SESSAO) notificar();
};

export function assinar(cb: () => void): () => void {
  ouvintes.add(cb);
  if (ouvintes.size === 1) window.addEventListener('storage', aoMudarOutraAba);
  return () => {
    ouvintes.delete(cb);
    if (ouvintes.size === 0) window.removeEventListener('storage', aoMudarOutraAba);
  };
}
