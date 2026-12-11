// @vitest-environment node
// Orçamento do Pinata (PINATA_ORCAMENTO_MS) trocado por 50 ms; Pinata sempre simulado, nenhuma rede de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RespostaIpfs } from '../src/contracts/certificado';
import { POST } from './ipfs';
import { pedido } from '../src/certificado/fixtures';

vi.mock('../src/certificado/regras.ts', async (original) => ({ ...(await original<object>()), PINATA_ORCAMENTO_MS: 50 }));

const LIMITE_DO_TESTE_MS = 1000; // sem o signal o POST fica pendurado: o teste cai aqui em vez de travar a suíte

type Resposta = (init: RequestInit) => Response | Promise<Response>;
let respostas: Resposta[];
let sinais: (AbortSignal | null | undefined)[];

const ok = (cid: string): Resposta => () => new Response(JSON.stringify({ IpfsHash: cid }), { status: 200 });
// Nunca resolve; só rejeita quando o signal do fetch aborta (como o fetch de verdade).
const pendurado: Resposta = (init) =>
  new Promise((_, rejeitar) => init.signal?.addEventListener('abort', () => rejeitar(init.signal?.reason), { once: true }));
// Responde 200, mas o corpo nunca termina de chegar.
const corpoPendurado: Resposta = () => new Response(new ReadableStream({ start() {} }), { status: 200 });

beforeEach(() => {
  sinais = [];
  vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
    sinais.push(init.signal);
    const proxima = respostas.shift();
    return proxima ? Promise.resolve().then(() => proxima(init)) : Promise.reject(new Error('chamada a mais'));
  }));
  vi.stubEnv('CODIGO_TURMA', 'fake-codigo-turma-123');
  vi.stubEnv('PINATA_JWT', 'fake-jwt-pinata');
  vi.stubEnv('ATE', '2999-12-31');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function enviarComLimite() {
  const inicio = Date.now();
  const res = await Promise.race([
    POST(new Request('https://site/api/ipfs', { method: 'POST', body: JSON.stringify(pedido()) })),
    new Promise<never>((_, rejeitar) => setTimeout(() => rejeitar(new Error('POST pendurado: o fetch não tem signal')), LIMITE_DO_TESTE_MS)),
  ]);
  expect(res.headers.get('content-type')).toBe('application/json');
  return { status: res.status, corpo: (await res.json()) as RespostaIpfs, ms: Date.now() - inicio };
}

describe('orçamento total do Pinata', () => {
  it('chamada normal: o fetch leva um signal, ainda não abortado', async () => {
    respostas = [ok('bafyarte111'), ok('bafyjson222')];
    expect((await enviarComLimite()).status).toBe(200);
    expect(sinais).toHaveLength(2);
    for (const s of sinais) expect(s).toBeInstanceOf(AbortSignal);
    expect(sinais[0]).toBe(sinais[1]); // um orçamento só para os 2 uploads
  });

  it('1º upload pendurado → 502 pinata-falhou em bem menos de 1 s', async () => {
    respostas = [pendurado];
    const r = await enviarComLimite();
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, erro: 'pinata-falhou' } });
    expect(r.ms).toBeLessThan(500);
  });

  it('1º ok e 2º pendurado → 502 pinata-falhou (o 2º usa só o que sobrou)', async () => {
    respostas = [ok('bafyarte111'), pendurado];
    const r = await enviarComLimite();
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, erro: 'pinata-falhou' } });
    expect(sinais).toHaveLength(2);
    expect(r.ms).toBeLessThan(500);
  });

  it('200 com corpo que nunca termina → 502 (r.json() sob o mesmo sinal)', async () => {
    respostas = [corpoPendurado];
    const r = await enviarComLimite();
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, erro: 'pinata-falhou' } });
  });
});
