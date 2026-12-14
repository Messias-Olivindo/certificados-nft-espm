import type { MetadataForm } from '../contracts/types';

export const FIELDS: { chave: keyof MetadataForm; rotulo: string }[] = [
  { chave: 'nome', rotulo: 'o nome do certificado' },
  { chave: 'descricao', rotulo: 'a descrição' },
  { chave: 'emissor', rotulo: 'o emissor' },
  { chave: 'data', rotulo: 'a data' },
  { chave: 'identificador', rotulo: 'o identificador da equipe' },
];

export type FormErrors = Partial<Record<keyof MetadataForm, string>>;

function dataValid(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Os 5 campos são obrigatórios (decisão do CTO); vazio ou só espaços = erro.
export function validateForm(form: Partial<MetadataForm> | undefined): { ok: boolean; erros: FormErrors } {
  const errors: FormErrors = {};
  for (const { chave: key, rotulo: label } of FIELDS) {
    if (!(form?.[key] ?? '').trim()) errors[key] = `Falta preencher ${label}.`;
  }
  if (!errors.data && !dataValid(form!.data!.trim())) errors.data = 'Escreva a data assim: AAAA-MM-DD (exemplo: 2026-12-07).';
  return { ok: Object.keys(errors).length === 0, erros: errors };
}

// shortcut: só checa o formato; quem diz se o CID existe é a conferência nos gateways.
// CIDv0 = Qm + 44 base58; CIDv1 = baf + base32 minúsculo (aceita bafy… e o bafkrei… do Pinata).
const CID_OK = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})$/;
export function validateCid(cid: string | undefined, name = 'CID'): string | null {
  const c = cid ?? '';
  if (!c.trim()) return `Cole o ${name}.`;
  if (c !== c.trim() || /\s/.test(c)) return `O ${name} não pode ter espaços.`;
  if (CID_OK.test(c)) return null;
  if (/^ipfs:\/\//i.test(c)) return `Cole só o CID, sem ipfs:// na frente.`;
  if (c.startsWith('Qm')) {
    if (/[^1-9A-HJ-NP-Za-km-z]/.test(c)) return `O ${name} tem um caractere que não existe em CID (0, O, I, l ou símbolo). Copie de novo do Pinata.`;
    return `O ${name} que começa com Qm tem 46 caracteres; este tem ${c.length}. Copie o CID inteiro do Pinata.`;
  }
  if (c.startsWith('baf')) {
    if (/[A-Z]/.test(c)) return `O ${name} que começa com baf usa só letras minúsculas; este tem maiúscula. Copie de novo do Pinata.`;
    if (/[^a-z2-7]/.test(c.slice(3))) return `O ${name} tem um caractere que não existe em CID. Copie de novo do Pinata.`;
    return `O ${name} está curto demais (${c.length} caracteres). Copie o CID inteiro do Pinata.`;
  }
  return `O ${name} tem que começar com Qm ou baf (sem ipfs:// na frente).`;
}

// Atalho "Já tenho os CIDs": só avança com os DOIS CIDs válidos; diz qual falta.
export function validateCids(cidArtwork: string, cidJson: string): { ok: boolean; mensagem?: string } {
  const a = validateCid(cidArtwork, 'CID da arte');
  const j = validateCid(cidJson, 'CID do JSON');
  if (!a && !j) return { ok: true };
  if (a && j) return { ok: false, mensagem: 'Faltam os dois CIDs: o da arte e o do JSON.' };
  return { ok: false, mensagem: a ? `Falta o CID da arte. ${a}` : `Falta o CID do JSON. ${j}` };
}
