import { describe, expect, it } from 'vitest';
import { LIMITES, classificarErroPinata, lerArte, prazoEncerrado } from './index';
import { GIF, JPEG_FALSO, PNG_1X1 } from './fixtures';

const PNG_ASSINATURA = '\x89PNG\r\n\x1a\n';

describe('lerArte', () => {
  it('PNG e JPEG pela assinatura', () => {
    expect(lerArte(PNG_1X1)).toMatchObject({ ok: true, mime: 'image/png' });
    expect(lerArte(JPEG_FALSO)).toMatchObject({ ok: true, mime: 'image/jpeg' });
    const r = lerArte(PNG_1X1);
    expect(r.ok && r.bytes[0]).toBe(0x89);
  });

  it.each([
    ['GIF', GIF],
    ['vazio', ''],
    ['aspas no meio (M1b-1)', 'iVBORw0KGgoAAAA" onerror="x"'],
    ['espaço (atob aceita, não é canônico)', 'iVBORw0K Ggo='],
    ['sem padding', PNG_1X1.replace(/=+$/, '')],
    ['data URL inteira', `data:image/png;base64,${PNG_1X1}`],
  ])('%s → arte-invalida', (_, b64) => expect(lerArte(b64)).toEqual({ ok: false, erro: 'arte-invalida' }));

  it('string acima do limite → arte-grande antes de decodificar', () => {
    expect(lerArte('A'.repeat(LIMITES.arteCaracteres + 4))).toEqual({ ok: false, erro: 'arte-grande' });
  });

  it('bytes acima de 1 MB → arte-grande; exatamente 1 MB passa', () => {
    const de = (n: number) => btoa(PNG_ASSINATURA + '\0'.repeat(n - PNG_ASSINATURA.length));
    const grande = de(LIMITES.arteBytes + 1);
    expect(grande.length).toBeLessThanOrEqual(LIMITES.arteCaracteres); // passa na 1ª barreira, cai na 2ª
    expect(lerArte(grande)).toEqual({ ok: false, erro: 'arte-grande' });
    expect(lerArte(de(LIMITES.arteBytes)).ok).toBe(true);
  });
});

describe('prazoEncerrado', () => {
  const t = (iso: string) => Date.parse(iso);
  it('ATE vale até 23:59:59 -03:00 inclusive', () => {
    expect(prazoEncerrado('2026-12-14', t('2026-12-14T23:59:00-03:00'))).toBe(false);
    expect(prazoEncerrado('2026-12-14', t('2026-12-14T23:59:59.999-03:00'))).toBe(false);
    expect(prazoEncerrado('2026-12-14', t('2026-12-15T00:00:00-03:00'))).toBe(true);
    expect(prazoEncerrado('2026-12-14', t('2026-12-10T12:00:00-03:00'))).toBe(false);
  });
  it('ATE ausente ou inválido fecha', () => {
    for (const ate of [undefined, '', '14/12/2026', '2026-12-14T23:59', '2026-02-30', '2026-13-01', ' 2026-12-14'])
      expect(prazoEncerrado(ate, t('2026-12-10T12:00:00-03:00'))).toBe(true);
  });
});

describe('classificarErroPinata', () => {
  it.each([
    [429, '', 'limite-atingido'],
    [403, '{"error":"This key has reached its max uses"}', 'limite-atingido'],
    [401, 'usage limit exceeded', 'limite-atingido'],
    [401, 'invalid token', 'pinata-falhou'],
    [500, 'limit', 'pinata-falhou'],
    [400, '', 'pinata-falhou'],
  ] as const)('%i %s → %s', (status, corpo, esperado) => expect(classificarErroPinata(status, corpo)).toBe(esperado));
});
