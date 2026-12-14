import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readArtwork } from '../../certificate';
import { JPEG_1X1 } from '../../certificate/fixtures';
import { HEIGHT, WIDTH, redraw } from './redraw';

// A assinatura dos bytes decide (não o type nem o nome): PNG e JPEG de verdade começam assim.
const SIGNATURE_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SIGNATURE_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe1]);
const withSignature = (type: string) => (type === 'image/png' ? SIGNATURE_PNG : SIGNATURE_JPEG);
const file = (type: string, content = 'ORIGINAL-COM-GPS') => new File([withSignature(type), content], 'foto', { type });
const bytes = (b: number[] | string, name = 'x.png', type = 'image/png') => new File([typeof b === 'string' ? b : new Uint8Array(b)], name, { type });
const large = btoa('\xff\xd8\xff' + 'a'.repeat(1_100_000) + '\xff\xd9'); // JPEG de ~1,1 MB: passa de 1 MB
const jpeg = (b64: string) => `data:image/jpeg;base64,${b64}`;

let toDataURL: ReturnType<typeof vi.fn>;
let draw: ReturnType<typeof vi.fn>;
let sizeInHour: { w: number; h: number }[];

beforeEach(() => {
  sizeInHour = [];
  draw = vi.fn();
  toDataURL = vi.fn(function (this: HTMLCanvasElement) {
    sizeInHour.push({ w: this.width, h: this.height });
    return jpeg(JPEG_1X1);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: draw, fillStyle: '' } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(toDataURL as never);
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 800, close: vi.fn() })));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('redesenhar (M1b-7: sem EXIF/GPS, cabe em 1 MB)', () => {
  it('devolve só o base64 do JPEG novo: sem "data:", passa em lerArte e não contém os bytes do original', async () => {
    const r = await redraw(file('image/jpeg'));
    expect(r).toEqual({ ok: true, base64: JPEG_1X1 });
    if (!r.ok) return;
    expect(r.base64.startsWith('data:')).toBe(false);
    expect(readArtwork(r.base64).ok).toBe(true);
    expect(atob(r.base64)).not.toContain('ORIGINAL-COM-GPS');
  });

  it('desenha num canvas 1600×1131 cobrindo a moldura (escala pelo maior lado, centraliza, corta o excesso)', async () => {
    await redraw(file('image/png'));
    expect(sizeInHour).toEqual([{ w: WIDTH, h: HEIGHT }]);
    // 800×800 → escala 2 (1600/800) → 1600×1600; sobra vertical cortada: (1131-1600)/2
    expect(draw).toHaveBeenCalledWith(expect.anything(), 0, (HEIGHT - 1600) / 2, 1600, 1600);
    expect(toDataURL).toHaveBeenCalledWith('image/jpeg', 0.85);
  });

  it('PNG transparente: pinta o fundo de branco antes de desenhar', async () => {
    const fillRect = vi.fn();
    const order: string[] = [];
    fillRect.mockImplementation(() => order.push('fundo'));
    draw.mockImplementation(() => order.push('imagem'));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect, drawImage: draw, fillStyle: '' } as unknown as CanvasRenderingContext2D);
    await redraw(file('image/png'));
    expect(order).toEqual(['fundo', 'imagem']);
    expect(fillRect).toHaveBeenCalledWith(0, 0, WIDTH, HEIGHT);
  });

  it('passou de 1 MB: repete com qualidade 0.7 e depois 0.55', async () => {
    toDataURL.mockReturnValueOnce(jpeg(large)).mockReturnValueOnce(jpeg(large));
    const r = await redraw(file('image/jpeg'));
    expect(r).toEqual({ ok: true, base64: JPEG_1X1 });
    expect(toDataURL.mock.calls.map((c) => c[1])).toEqual([0.85, 0.7, 0.55]);
  });

  it('pesada em todas as qualidades: erro "pesada" (a tela manda escolher uma imagem menor)', async () => {
    toDataURL.mockReturnValue(jpeg(large));
    expect(await redraw(file('image/jpeg'))).toEqual({ ok: false, erro: 'pesada' });
  });

  it.each(['image/heic', 'image/gif', 'image/webp', 'application/pdf', ''])('tipo "%s" com conteúdo que não é PNG/JPEG é recusado sem abrir a imagem', async (type) => {
    expect(await redraw(new File(['ORIGINAL-COM-GPS'], 'foto', { type }))).toEqual({ ok: false, erro: 'formato' });
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  describe('assinatura dos bytes (T09-02)', () => {
    const GIF = [...'GIF89a'].map((c) => c.charCodeAt(0)).concat([1, 0, 1, 0, 0, 0]);
    it('GIF com nome .png e type image/png é recusado e a imagem nem é aberta', async () => {
      const Image = vi.fn();
      vi.stubGlobal('Image', Image);
      expect(await redraw(bytes(GIF, 'x.png', 'image/png'))).toEqual({ ok: false, erro: 'formato' });
      expect(createImageBitmap).not.toHaveBeenCalled();
      expect(Image).not.toHaveBeenCalled();
    });
    it('PNG só com a assinatura, type vazio e sem extensão: aceito (decide o byte, não o type)', async () => {
      expect(await redraw(bytes([...SIGNATURE_PNG, 0, 0, 0, 13], 'sem-extensao', ''))).toEqual({ ok: true, base64: JPEG_1X1 });
    });
    it('JPEG só com a assinatura, mesmo com type errado: aceito', async () => {
      expect(await redraw(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], 'x.heic', 'image/heic'))).toEqual({ ok: true, base64: JPEG_1X1 });
    });
    it.each([
      ['vazio', []],
      ['3 bytes que não são JPEG', [1, 2, 3]],
      ['PNG cortado no meio da assinatura', [0x89, 0x50, 0x4e, 0x47]],
      ['começa como JPEG mas falta 1 byte', [0xff, 0xd8]],
    ])('arquivo %s é recusado', async (_n, b) => {
      expect(await redraw(bytes(b))).toEqual({ ok: false, erro: 'formato' });
      expect(createImageBitmap).not.toHaveBeenCalled();
    });
  });

  it('arquivo que diz ser JPG mas não abre como imagem: formato', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('não abre'); }));
    vi.stubGlobal('Image', class { set src(_: string) { queueMicrotask(() => (this as unknown as { onerror: () => void }).onerror()); } });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    expect(await redraw(file('image/jpeg'))).toEqual({ ok: false, erro: 'formato' });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x'); // não vaza a URL
  });

  it('sem createImageBitmap: abre por Image + createObjectURL e revoga a URL', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    vi.stubGlobal('Image', class {
      onload: () => void = () => undefined; naturalWidth = 3200; naturalHeight = 1131;
      set src(_: string) { queueMicrotask(() => this.onload()); }
    });
    URL.createObjectURL = vi.fn(() => 'blob:y');
    URL.revokeObjectURL = vi.fn();
    expect(await redraw(file('image/jpeg'))).toEqual({ ok: true, base64: JPEG_1X1 });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:y');
    expect(draw).toHaveBeenCalledWith(expect.anything(), -800, 0, 3200, 1131); // mais larga que a moldura: corta dos lados
  });

  it('navegador que não exporta JPEG (devolve PNG): formato, nunca sobe o PNG', async () => {
    toDataURL.mockReturnValue('data:image/png;base64,AAAA');
    expect(await redraw(file('image/jpeg'))).toEqual({ ok: false, erro: 'formato' });
  });
});
