import { describe, expect, it } from 'vitest';
import { LIMITES, classificarErroPinata, lerArte, prazoEncerrado } from './index';
import { GIF, JPEG_1X1, PNG_1X1 } from './fixtures';

const PNG_ASSINATURA = '\x89PNG\r\n\x1a\n';
const PNG_IHDR = '\0\0\0\x0dIHDR';
const PNG_IEND = '\0\0\0\0IEND\xaeB`\x82'; // chunk IEND com o CRC de verdade
const cortar = (b64: string, inicio: number, fim?: number) => btoa(atob(b64).slice(inicio, fim));

describe('lerArte', () => {
  it('PNG e JPEG pela assinatura', () => {
    expect(lerArte(PNG_1X1)).toMatchObject({ ok: true, mime: 'image/png' });
    expect(lerArte(JPEG_1X1)).toMatchObject({ ok: true, mime: 'image/jpeg' });
    const r = lerArte(PNG_1X1);
    expect(r.ok && r.bytes[0]).toBe(0x88);
  });

  it.each([
    ['GIF', GIF],
    ['vazio', ''],
    ['aspas no meio (M1b-1)', 'iVBORw0KGgoAAAA" onerror="x"'],
    ['espaço (atob aceita, não é canônico)', 'iVBORw0K Ggo='],
    ['sem padding', PNG_1X1.replace(/=+$/, '')],
    ['data URL inteira', `data:image/png;base64,${PNG_1X1}`],
    ['URL-safe (-_ no lugar de +/)', JPEG_1X1.replace(/\+/g, '-').replace(/\//g, '_')],
  ])('%s → arte-invalida', (_, b64) => expect(lerArte(b64)).toEqual({ ok: false, erro: 'arte-invalida' }));

  // T07-38: estrutura mínima, não só a assinatura.
  it.each([
    ['PNG de 8 bytes (só a assinatura)', btoa(PNG_ASSINATURA)],
    ['PNG de 20 bytes (assinatura + cabeçalho do IHDR + 4)', btoa(PNG_ASSINATURA + PNG_IHDR + '\0\0\0\x01')],
    ['JPEG de 3 bytes', btoa('\xff\xd8\xff')],
    ['PNG sem IEND (cortado)', cortar(PNG_1X1, 0, -12)],
    ['PNG com IEND fora do fim', btoa(atob(PNG_1X1) + '\0')],
    ['PNG sem IHDR logo depois da assinatura', btoa(PNG_ASSINATURA + PNG_IEND)],
    ['JPEG sem EOI (cortado)', cortar(JPEG_1X1, 0, -2)],
  ])('%s → arte-invalida', (_, b64) => expect(lerArte(b64)).toEqual({ ok: false, erro: 'arte-invalida' }));

  it('string acima do limite → arte-grande antes de decodificar', () => {
    expect(lerArte('A'.repeat(LIMITES.arteCaracteres + 4))).toEqual({ ok: false, erro: 'arte-grande' });
  });

  it('bytes acima de 1 MB → arte-grande; exatamente 1 MB passa', () => {
    const de = (n: number) => btoa(PNG_ASSINATURA + PNG_IHDR + '\0'.repeat(n - 16 - PNG_IEND.length) + PNG_IEND); // PNG com estrutura, n bytes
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

// T07-30 (CTO decidiu 20:36): só o status decide; só 403 é limite-atingido.
describe('classificarErroPinata', () => {
  it.each([
    [403, 'limite-atingido'],
    [429, 'pinata-falhou'],
    [401, 'pinata-falhou'],
    [500, 'pinata-falhou'],
    [502, 'pinata-falhou'],
    [200, 'pinata-falhou'],
  ] as const)('%i → %s', (status, esperado) => expect(classificarErroPinata(status)).toBe(esperado));
});
