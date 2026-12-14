// @vitest-environment node
// Orçamento do Pinata (PINATA_ORCAMENTO_MS) trocado por 50 ms; Pinata sempre simulado, nenhuma rede de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpfsResponse } from '../src/contracts/certificate';
import { POST } from './ipfs';
import { request } from '../src/certificate/fixtures';

vi.mock('../src/certificate/rules.ts', async (original) => ({ ...(await original<object>()), PINATA_BUDGET_MS: 50 }));

const LIMIT_OF_TESTE_MS = 1000; // sem o signal o POST fica pendurado: o teste cai aqui em vez de travar a suíte

type FakeResponse = (init: RequestInit) => Response | Promise<Response>;
let responses: FakeResponse[];
let sinais: (AbortSignal | null | undefined)[];

const ok = (cid: string): FakeResponse => () => new Response(JSON.stringify({ IpfsHash: cid }), { status: 200 });
// Nunca resolve; só rejeita quando o signal do fetch aborta (como o fetch de verdade).
const pendurado: FakeResponse = (init) =>
  new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true }));
// Responde 200, mas o corpo nunca termina de chegar.
const bodyPendurado: FakeResponse = () => new Response(new ReadableStream({ start() {} }), { status: 200 });

beforeEach(() => {
  sinais = [];
  vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
    sinais.push(init.signal);
    const proxima = responses.shift();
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

async function submitWithLimit() {
  const start = Date.now();
  const res = await Promise.race([
    POST(new Request('https://site/api/ipfs', { method: 'POST', body: JSON.stringify(request()) })),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('POST pendurado: o fetch não tem signal')), LIMIT_OF_TESTE_MS)),
  ]);
  expect(res.headers.get('content-type')).toBe('application/json');
  return { status: res.status, corpo: (await res.json()) as IpfsResponse, ms: Date.now() - start };
}

describe('orçamento total do Pinata', () => {
  it('chamada normal: o fetch leva um signal, ainda não abortado', async () => {
    responses = [ok('bafyarte111'), ok('bafyjson222')];
    expect((await submitWithLimit()).status).toBe(200);
    expect(sinais).toHaveLength(2);
    for (const s of sinais) expect(s).toBeInstanceOf(AbortSignal);
    expect(sinais[0]).toBe(sinais[1]); // um orçamento só para os 2 uploads
  });

  it('1º upload pendurado → 502 pinata-falhou em bem menos de 1 s', async () => {
    responses = [pendurado];
    const r = await submitWithLimit();
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, erro: 'pinata-falhou' } });
    expect(r.ms).toBeLessThan(500);
  });

  it('1º ok e 2º pendurado → 502 pinata-falhou (o 2º usa só o que sobrou)', async () => {
    responses = [ok('bafyarte111'), pendurado];
    const r = await submitWithLimit();
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, erro: 'pinata-falhou' } });
    expect(sinais).toHaveLength(2);
    expect(r.ms).toBeLessThan(500);
  });

  it('200 com corpo que nunca termina → 502 (r.json() sob o mesmo sinal)', async () => {
    responses = [bodyPendurado];
    const r = await submitWithLimit();
    expect(r).toMatchObject({ status: 502, corpo: { ok: false, erro: 'pinata-falhou' } });
  });
});
