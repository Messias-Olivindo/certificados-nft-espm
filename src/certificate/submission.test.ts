import { describe, expect, it } from 'vitest';
import { LIMITS, classifyErrorPinata, readArtwork, deadlineClosed } from './index';
import { GIF, JPEG_1X1, PNG_1X1 } from './fixtures';

const PNG_SIGNATURE = '\x89PNG\r\n\x1a\n';
const PNG_IHDR = '\0\0\0\x0dIHDR';
const PNG_IEND = '\0\0\0\0IEND\xaeB`\x82'; // chunk IEND com o CRC de verdade
const crop = (b64: string, start: number, end?: number) => btoa(atob(b64).slice(start, end));

describe('lerArte', () => {
  it('PNG e JPEG pela assinatura', () => {
    expect(readArtwork(PNG_1X1)).toMatchObject({ ok: true, mime: 'image/png' });
    expect(readArtwork(JPEG_1X1)).toMatchObject({ ok: true, mime: 'image/jpeg' });
    const r = readArtwork(PNG_1X1);
    expect(r.ok && r.bytes[0]).toBe(0x89);
  });

  it.each([
    ['GIF', GIF],
    ['vazio', ''],
    ['aspas no meio (M1b-1)', 'iVBORw0KGgoAAAA" onerror="x"'],
    ['espaço (atob aceita, não é canônico)', 'iVBORw0K Ggo='],
    ['sem padding', PNG_1X1.replace(/=+$/, '')],
    ['data URL inteira', `data:image/png;base64,${PNG_1X1}`],
    ['URL-safe (-_ no lugar de +/)', JPEG_1X1.replace(/\+/g, '-').replace(/\//g, '_')],
  ])('%s → arte-invalida', (_, b64) => expect(readArtwork(b64)).toEqual({ ok: false, erro: 'arte-invalida' }));

  // T07-38: estrutura mínima, não só a assinatura.
  it.each([
    ['PNG de 8 bytes (só a assinatura)', btoa(PNG_SIGNATURE)],
    ['PNG de 20 bytes (assinatura + cabeçalho do IHDR + 4)', btoa(PNG_SIGNATURE + PNG_IHDR + '\0\0\0\x01')],
    ['JPEG de 3 bytes', btoa('\xff\xd8\xff')],
    ['PNG sem IEND (cortado)', crop(PNG_1X1, 0, -12)],
    ['PNG com IEND fora do fim', btoa(atob(PNG_1X1) + '\0')],
    ['PNG sem IHDR logo depois da assinatura', btoa(PNG_SIGNATURE + PNG_IEND)],
    ['JPEG sem EOI (cortado)', crop(JPEG_1X1, 0, -2)],
  ])('%s → arte-invalida', (_, b64) => expect(readArtwork(b64)).toEqual({ ok: false, erro: 'arte-invalida' }));

  it('string acima do limite → arte-grande antes de decodificar', () => {
    expect(readArtwork('A'.repeat(LIMITS.arteCaracteres + 4))).toEqual({ ok: false, erro: 'arte-grande' });
  });

  it('bytes acima de 1 MB → arte-grande; exatamente 1 MB passa', () => {
    const of = (n: number) => btoa(PNG_SIGNATURE + PNG_IHDR + '\0'.repeat(n - 16 - PNG_IEND.length) + PNG_IEND); // PNG com estrutura, n bytes
    const large = of(LIMITS.arteBytes + 1);
    expect(large.length).toBeLessThanOrEqual(LIMITS.arteCaracteres); // passa na 1ª barreira, cai na 2ª
    expect(readArtwork(large)).toEqual({ ok: false, erro: 'arte-grande' });
    expect(readArtwork(of(LIMITS.arteBytes)).ok).toBe(true);
  });
});

describe('prazoEncerrado', () => {
  const t = (iso: string) => Date.parse(iso);
  it('ATE vale até 23:59:59 -03:00 inclusive', () => {
    expect(deadlineClosed('2026-12-14', t('2026-12-14T23:59:00-03:00'))).toBe(false);
    expect(deadlineClosed('2026-12-14', t('2026-12-14T23:59:59.999-03:00'))).toBe(false);
    expect(deadlineClosed('2026-12-14', t('2026-12-15T00:00:00-03:00'))).toBe(true);
    expect(deadlineClosed('2026-12-14', t('2026-12-10T12:00:00-03:00'))).toBe(false);
  });
  it('ATE ausente ou inválido fecha', () => {
    for (const until of [undefined, '', '14/12/2026', '2026-12-14T23:59', '2026-02-30', '2026-13-01', ' 2026-12-14'])
      expect(deadlineClosed(until, t('2026-12-10T12:00:00-03:00'))).toBe(true);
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
  ] as const)('%i → %s', (status, expected) => expect(classifyErrorPinata(status)).toBe(expected));
});
