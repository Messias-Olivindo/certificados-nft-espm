// Todas as regras e listas do certificado num lugar só (T-07). Mudar regra = mudar aqui.
import type { CorTexto, Tamanho } from '../contracts/certificado';

// Limites do pedido (contracts/certificado.ts) e do envio.
export const LIMITES = {
  codigoTurma: 200,
  nome: 80,
  descricao: 300,
  camposMin: 1,
  camposMax: 10,
  rotulo: 40,
  valor: 120,
  posicaoMin: 0,
  posicaoMax: 100,
  arteBytes: 1_048_576,      // 1 MB decodificado
  arteCaracteres: 1_398_104, // base64 de 1 MB: confere a string antes de decodificar
  corpo: 1_500_000,          // corpo do POST inteiro (arte + campos)
} as const;

export const ID_CAMPO = /^[a-z0-9-]{1,32}$/;

// Tabelas fixas do SVG: o pedido só escolhe a chave; nunca indexar objeto por string do pedido.
export const TAMANHOS: ReadonlyMap<Tamanho, number> = new Map([['P', 36], ['M', 56], ['G', 88]]);
export const CORES: ReadonlyMap<CorTexto, string> = new Map([['clara', '#F7F5F0'], ['escura', '#0B2545']]);

// Só para CHECAR dado pessoal (o texto que vai ao SVG/JSON não muda): largura cheia e ＠ viram ASCII (NFKC) e
// invisíveis (\p{Cf}: U+200B, U+00AD, U+2060…) somem, para "123\u200B456", "１２３４５６" e "No\u200Bme" não driblarem a regra.
export const normalizarParaChecagem = (s: string) => s.normalize('NFKC').replace(/\p{Cf}/gu, '');

// Dado pessoal no texto (sempre depois de normalizarParaChecagem).
export const PADROES_DADO_PESSOAL: readonly { padrao: RegExp; motivo: string }[] = [
  { padrao: /[^\s@]+@[^\s@]+\.[^\s@]+/, motivo: 'Parece um e-mail. O certificado é público: não coloque dado de aluno.' },
  // CPF 3-3-3-2 com '.', espaço ou '-' (ou nada) entre os grupos, misturados: 123.456.789 09, 123 456 789 09, 12345678909.
  { padrao: /(?<!\d)\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}(?!\d)/, motivo: 'Parece um CPF. O certificado é público: não coloque dado de aluno.' },
  // shortcut: RA = 6+ dígitos seguidos, porque o formato real do RA da ESPM ainda não foi medido; trocar quando medir.
  // CTO decidiu 20:36 (decisoes.md, T07-11): 14122026 e ESPM-123456 seguem barrados; o motivo ensina a escrever a data.
  { padrao: /(?<!\d)\d{6,}(?!\d)/, motivo: 'Parece um RA; se for data, escreva 14/12/2026. O certificado é público: não coloque dado de aluno.' },
];

// Rótulo barrado se QUALQUER palavra inteira dele estiver aqui (depois de normalizar e juntar "e-mail"/"e mail").
// CTO decidiu 20:36 (decisoes.md, T07-14): palavra inteira, não igualdade exata, para pegar "Nome do aluno" e "Membros: 5";
// "Nomeação" passa porque a palavra é outra.
export const PALAVRAS_BARRADAS: ReadonlySet<string> = new Set([
  'nome', 'ra', 'email', 'cpf', 'aluno', 'alunos', 'aluna', 'alunas', 'matricula', 'matriculas',
  'participante', 'participantes', 'membro', 'membros',
]);
export const MOTIVO_ROTULO = "Esse rótulo pede dado de aluno. O certificado é público: use 'Equipe' ou 'Curso'.";

// "Transferível: não" é acrescentado sempre pelo servidor; ninguém pode mandar outro.
export const ROTULO_TRANSFERIVEL = 'Transferível';
const ROTULOS_RESERVADOS: ReadonlySet<string> = new Set(['transferivel']);

// minúsculo, sem acento, sem invisíveis, hífens unificados, sem pontuação nas pontas, espaços colapsados
export function normalizarRotulo(rotulo: string): string {
  return normalizarParaChecagem(rotulo)
    .replace(/[\u2010-\u2015\u2212]/g, '-') // ‐ ‑ ‒ – — ― − viram "-" (pega "E‑mail", "E–mail")
    .normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '');
}
// Duas leituras: (a) palavras separadas por qualquer não-alfanumérico; (b) sem pontuação, quebrado por espaço
// ("R.A." → "ra", "C.P.F." → "cpf", "e_mail" → "email").
export function rotuloBarrado(rotulo: string): boolean {
  const n = normalizarRotulo(rotulo).replace(/\be[ -]?mail\b/g, 'email');
  return [...n.split(/[^a-z0-9]+/), ...n.replace(/[\p{P}\p{S}]/gu, '').split(' ')].some((p) => PALAVRAS_BARRADAS.has(p));
}
export const rotuloReservado = (rotulo: string) => ROTULOS_RESERVADOS.has(normalizarRotulo(rotulo));

// Prazo: ATE=AAAA-MM-DD vale até 23:59:59 -03:00 desse dia, inclusive.
// CTO decidiu 20:36 (decisoes.md, T07-35): ATE ausente ou inválido FECHA o envio (o site fica no ar sem prazo; M1-4(3)).
export const FORMATO_ATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const FUSO_ATE_HORAS = 3; // -03:00

// Status do Pinata → erro. CTO decidiu 20:36 (decisoes.md, T07-30): só 403 é limite-atingido; 429 (taxa, temporário),
// 401, 500 e todo o resto viram pinata-falhou. O corpo do erro do Pinata não é lido.
// NÃO MEDIDO: o status real da chave legada com maxUses esgotado; a T-12 mede. Se não for 403, muda só aqui.
export const PINATA_ERRO_POR_STATUS: ReadonlyMap<number, 'limite-atingido'> = new Map([[403, 'limite-atingido']]);

// Orçamento TOTAL dos 2 uploads ao Pinata (o 2º usa só o que sobrou), abaixo dos 10 s padrão da Vercel.
// Se a T-12 pôr maxDuration maior, pode subir; manter abaixo dele.
export const PINATA_ORCAMENTO_MS = 8000;
