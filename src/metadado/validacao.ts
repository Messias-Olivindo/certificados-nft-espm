import type { FormMetadado } from '../contracts/tipos';

export const CAMPOS: { chave: keyof FormMetadado; rotulo: string }[] = [
  { chave: 'nome', rotulo: 'o nome do certificado' },
  { chave: 'descricao', rotulo: 'a descrição' },
  { chave: 'emissor', rotulo: 'o emissor' },
  { chave: 'data', rotulo: 'a data' },
  { chave: 'identificador', rotulo: 'o identificador da equipe' },
];

export type ErrosForm = Partial<Record<keyof FormMetadado, string>>;

function dataValida(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Os 5 campos são obrigatórios (decisão do CTO); vazio ou só espaços = erro.
export function validarForm(form: Partial<FormMetadado> | undefined): { ok: boolean; erros: ErrosForm } {
  const erros: ErrosForm = {};
  for (const { chave, rotulo } of CAMPOS) {
    if (!(form?.[chave] ?? '').trim()) erros[chave] = `Falta preencher ${rotulo}.`;
  }
  if (!erros.data && !dataValida(form!.data!.trim())) erros.data = 'Escreva a data assim: AAAA-MM-DD (exemplo: 2026-12-07).';
  return { ok: Object.keys(erros).length === 0, erros };
}

// shortcut: só checa o formato; quem diz se o CID existe é a conferência nos gateways.
export function validarCid(cid: string | undefined, nome = 'CID'): string | null {
  const c = cid ?? '';
  if (!c.trim()) return `Cole o ${nome}.`;
  if (c !== c.trim() || /\s/.test(c)) return `O ${nome} não pode ter espaços.`;
  if (!/^(Qm|bafy)[A-Za-z0-9]+$/.test(c)) return `O ${nome} tem que começar com Qm ou bafy (sem ipfs:// na frente).`;
  return null;
}

// Atalho "Já tenho os CIDs": só avança com os DOIS CIDs válidos; diz qual falta.
export function validarCids(cidArte: string, cidJson: string): { ok: boolean; mensagem?: string } {
  const a = validarCid(cidArte, 'CID da arte');
  const j = validarCid(cidJson, 'CID do JSON');
  if (!a && !j) return { ok: true };
  if (a && j) return { ok: false, mensagem: 'Faltam os dois CIDs: o da arte e o do JSON.' };
  return { ok: false, mensagem: a ? `Falta o CID da arte. ${a}` : `Falta o CID do JSON. ${j}` };
}
