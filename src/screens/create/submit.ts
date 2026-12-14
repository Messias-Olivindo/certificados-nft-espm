// POST /api/ipfs e o mapa de cada erro para uma mensagem com próximo passo.
import type { IpfsRequest } from '../../contracts/certificate';

export const TEMPO_MS = 25_000;

export type Result =
  | { ok: true; cidArte: string; cidJson: string }
  | { ok: false; erro: string; detalhe: string; campoId?: string }; // erro 'rede' = não chegou resposta que a gente entenda

const NETWORK: Result = { ok: false, erro: 'rede', detalhe: '' };
const INVALID: Result = { ok: false, erro: 'resposta-invalida', detalhe: '' }; // nunca carrega o valor recebido

// Mesmo padrão do servidor (api/ipfs.ts:12: ^[A-Za-z0-9]{1,128}$) e, no cliente, mínimo de 46: CID v0 ('Qm…') tem 46, v1 ('bafy…') tem 59.
const CID = /^[A-Za-z0-9]{46,128}$/;

// limite: o servidor NÃO devolve o código da arte quando o 2º arquivo falha depois de o 1º ter subido.
// Por isso, num erro, a tela não promete nem mostra código nenhum: só manda clicar de novo.
export async function submitRequest(request: IpfsRequest): Promise<Result> {
  const abortController = new AbortController();
  const clock = setTimeout(() => abortController.abort(), TEMPO_MS);
  try {
    const r = await fetch('/api/ipfs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: abortController.signal,
    });
    const body: unknown = await r.json(); // HTML, corpo vazio ou 404 do Vite caem no catch
    if (typeof body !== 'object' || body === null) return NETWORK;
    const o = body as Record<string, unknown>;
    if (o.ok === true) {
      if (!r.ok) return NETWORK;
      if (typeof o.cidArte !== 'string' || typeof o.cidJson !== 'string' || !CID.test(o.cidArte) || !CID.test(o.cidJson)) return INVALID;
      return { ok: true, cidArte: o.cidArte, cidJson: o.cidJson };
    }
    if (o.ok !== false || typeof o.erro !== 'string') return NETWORK;
    return {
      ok: false,
      erro: o.erro,
      detalhe: typeof o.detalhe === 'string' ? o.detalhe : '',
      ...(typeof o.campoId === 'string' ? { campoId: o.campoId } : {}),
    };
  } catch {
    return NETWORK; // sem internet, aborto por tempo ou corpo que não é JSON
  } finally {
    clearTimeout(clock);
  }
}

export interface Message { texto: string; passo: string }

const GENERIC: Message = { texto: 'O envio não funcionou.', passo: 'Tente de novo; se repetir, avise a equipe.' };

// Só dado-pessoal e campos-invalidos usam o detalhe do servidor (texto nosso, em português, sobre o que o aluno escreveu).
// Os outros detalhes citam "professor" e "CID": a tela usa o texto dela.
export function messageOfError(r: Extract<Result, { ok: false }>): Message {
  const detail = r.detalhe.trim();
  switch (r.erro) {
    case 'codigo-invalido': return { texto: 'O código da turma não confere.', passo: 'Confira o código da turma com a equipe e digite de novo.' };
    case 'envio-encerrado': return { texto: 'O prazo de envio acabou.', passo: 'Fale com a equipe.' };
    case 'arte-invalida': return { texto: 'O servidor não aceitou a imagem.', passo: 'Escolha a imagem de novo; se repetir, exporte como JPG.' };
    case 'arte-grande': return { texto: 'A imagem é pesada.', passo: 'Escolha uma menor.' };
    case 'dado-pessoal': return { texto: detail || 'O certificado tem dado pessoal.', passo: 'Tire o dado pessoal e tente de novo.' };
    case 'campos-invalidos': return { texto: detail || 'Alguma informação não está certa.', passo: 'Corrija o campo marcado e tente de novo.' };
    case 'pinata-falhou': return { texto: 'O serviço que guarda os arquivos falhou.', passo: 'Espere um minuto e clique de novo.' };
    case 'limite-atingido': return { texto: 'O limite de envios desta turma acabou.', passo: 'Avise a equipe; não adianta tentar de novo.' };
    case 'resposta-invalida': return { texto: 'O servidor devolveu um código que não parece certo. Não use esse código.', passo: 'Tente de novo; se repetir, avise a equipe.' };
    case 'rede': return { texto: 'Não consegui falar com o servidor de envio.', passo: 'Confira a internet e tente de novo; se repetir, avise a equipe.' };
    default: return GENERIC;
  }
}
