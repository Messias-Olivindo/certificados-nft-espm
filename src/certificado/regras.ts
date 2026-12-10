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

// Dado pessoal no texto.
export const PADROES_DADO_PESSOAL: readonly { padrao: RegExp; motivo: string }[] = [
  { padrao: /[^\s@]+@[^\s@]+\.[^\s@]+/, motivo: 'Parece um e-mail. O certificado é público: não coloque dado de aluno.' },
  { padrao: /(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/, motivo: 'Parece um CPF. O certificado é público: não coloque dado de aluno.' },
  { padrao: /(?<!\d)\d{11}(?!\d)/, motivo: 'Parece um CPF. O certificado é público: não coloque dado de aluno.' },
  // shortcut: RA = 6+ dígitos seguidos, porque o formato real do RA da ESPM ainda não foi medido; trocar quando medir.
  // CTO decide: datas sem separador (14122026) e códigos como ESPM-123456 hoje são barrados por esta regra.
  { padrao: /(?<!\d)\d{6,}(?!\d)/, motivo: 'Parece um RA ou número de documento. O certificado é público: não coloque dado de aluno.' },
];

// Rótulos comparados por IGUALDADE exata depois de normalizar.
// CTO decide: "Nome do curso", "Nome da equipe" (e também "Nome do aluno") hoje passam, porque não são iguais a "nome".
export const ROTULOS_BARRADOS: ReadonlySet<string> = new Set([
  'nome', 'ra', 'e-mail', 'email', 'cpf', 'aluno', 'matricula', 'participante', 'membro',
]);
export const MOTIVO_ROTULO = 'Esse rótulo pede dado de aluno (nome, RA, e-mail, CPF, matrícula). O certificado é público: use informações da equipe ou do curso.';

// "Transferível: não" é acrescentado sempre pelo servidor; ninguém pode mandar outro.
export const ROTULO_TRANSFERIVEL = 'Transferível';
const ROTULOS_RESERVADOS: ReadonlySet<string> = new Set(['transferivel']);

// minúsculo, sem acento, sem pontuação nas pontas, espaços colapsados
export function normalizarRotulo(rotulo: string): string {
  return rotulo
    .normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, '');
}
export const rotuloBarrado = (rotulo: string) => ROTULOS_BARRADOS.has(normalizarRotulo(rotulo));
export const rotuloReservado = (rotulo: string) => ROTULOS_RESERVADOS.has(normalizarRotulo(rotulo));

// Prazo: ATE=AAAA-MM-DD vale até 23:59:59 -03:00 desse dia, inclusive.
// CTO decide: ATE ausente ou inválido FECHA o envio (o site fica no ar sem prazo; M1-4(3)).
export const FORMATO_ATE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const FUSO_ATE_HORAS = 3; // -03:00

// CTO decide: resposta do Pinata de chave sem usos (não medida). 429 sempre; 401/403 só se o corpo falar de limite.
export const PINATA_LIMITE_CORPO = /max.?uses|usage|limit|quota|exceed/i;
