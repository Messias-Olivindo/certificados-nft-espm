import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lerArte } from '../../certificado';
import { JPEG_1X1 } from '../../certificado/fixtures';
import { ALTURA, LARGURA, redesenhar } from './redesenhar';

// A assinatura dos bytes decide (não o type nem o nome): PNG e JPEG de verdade começam assim.
const ASSINATURA_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ASSINATURA_JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe1]);
const comAssinatura = (tipo: string) => (tipo === 'image/png' ? ASSINATURA_PNG : ASSINATURA_JPEG);
const arquivo = (tipo: string, conteudo = 'ORIGINAL-COM-GPS') => new File([comAssinatura(tipo), conteudo], 'foto', { type: tipo });
const bytes = (b: number[] | string, nome = 'x.png', tipo = 'image/png') => new File([typeof b === 'string' ? b : new Uint8Array(b)], nome, { type: tipo });
const grande = btoa('\xff\xd8\xff' + 'a'.repeat(1_100_000) + '\xff\xd9'); // JPEG de ~1,1 MB: passa de 1 MB
const jpeg = (b64: string) => `data:image/jpeg;base64,${b64}`;

let toDataURL: ReturnType<typeof vi.fn>;
let desenhar: ReturnType<typeof vi.fn>;
let tamanhoNaHora: { w: number; h: number }[];

beforeEach(() => {
  tamanhoNaHora = [];
  desenhar = vi.fn();
  toDataURL = vi.fn(function (this: HTMLCanvasElement) {
    tamanhoNaHora.push({ w: this.width, h: this.height });
    return jpeg(JPEG_1X1);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: desenhar, fillStyle: '' } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(toDataURL as never);
  vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 800, close: vi.fn() })));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('redesenhar (M1b-7: sem EXIF/GPS, cabe em 1 MB)', () => {
  it('devolve só o base64 do JPEG novo: sem "data:", passa em lerArte e não contém os bytes do original', async () => {
    const r = await redesenhar(arquivo('image/jpeg'));
    expect(r).toEqual({ ok: true, base64: JPEG_1X1 });
    if (!r.ok) return;
    expect(r.base64.startsWith('data:')).toBe(false);
    expect(lerArte(r.base64).ok).toBe(true);
    expect(atob(r.base64)).not.toContain('ORIGINAL-COM-GPS');
  });

  it('desenha num canvas 1600×1131 cobrindo a moldura (escala pelo maior lado, centraliza, corta o excesso)', async () => {
    await redesenhar(arquivo('image/png'));
    expect(tamanhoNaHora).toEqual([{ w: LARGURA, h: ALTURA }]);
    // 800×800 → escala 2 (1600/800) → 1600×1600; sobra vertical cortada: (1131-1600)/2
    expect(desenhar).toHaveBeenCalledWith(expect.anything(), 0, (ALTURA - 1600) / 2, 1600, 1600);
    expect(toDataURL).toHaveBeenCalledWith('image/jpeg', 0.85);
  });

  it('PNG transparente: pinta o fundo de branco antes de desenhar', async () => {
    const fillRect = vi.fn();
    const ordem: string[] = [];
    fillRect.mockImplementation(() => ordem.push('fundo'));
    desenhar.mockImplementation(() => ordem.push('imagem'));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect, drawImage: desenhar, fillStyle: '' } as unknown as CanvasRenderingContext2D);
    await redesenhar(arquivo('image/png'));
    expect(ordem).toEqual(['fundo', 'imagem']);
    expect(fillRect).toHaveBeenCalledWith(0, 0, LARGURA, ALTURA);
  });

  it('passou de 1 MB: repete com qualidade 0.7 e depois 0.55', async () => {
    toDataURL.mockReturnValueOnce(jpeg(grande)).mockReturnValueOnce(jpeg(grande));
    const r = await redesenhar(arquivo('image/jpeg'));
    expect(r).toEqual({ ok: true, base64: JPEG_1X1 });
    expect(toDataURL.mock.calls.map((c) => c[1])).toEqual([0.85, 0.7, 0.55]);
  });

  it('pesada em todas as qualidades: erro "pesada" (a tela manda escolher uma imagem menor)', async () => {
    toDataURL.mockReturnValue(jpeg(grande));
    expect(await redesenhar(arquivo('image/jpeg'))).toEqual({ ok: false, erro: 'pesada' });
  });

  it.each(['image/heic', 'image/gif', 'image/webp', 'application/pdf', ''])('tipo "%s" com conteúdo que não é PNG/JPEG é recusado sem abrir a imagem', async (tipo) => {
    expect(await redesenhar(new File(['ORIGINAL-COM-GPS'], 'foto', { type: tipo }))).toEqual({ ok: false, erro: 'formato' });
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  describe('assinatura dos bytes (T09-02)', () => {
    const GIF = [...'GIF89a'].map((c) => c.charCodeAt(0)).concat([1, 0, 1, 0, 0, 0]);
    it('GIF com nome .png e type image/png é recusado e a imagem nem é aberta', async () => {
      const Imagem = vi.fn();
      vi.stubGlobal('Image', Imagem);
      expect(await redesenhar(bytes(GIF, 'x.png', 'image/png'))).toEqual({ ok: false, erro: 'formato' });
      expect(createImageBitmap).not.toHaveBeenCalled();
      expect(Imagem).not.toHaveBeenCalled();
    });
    it('PNG só com a assinatura, type vazio e sem extensão: aceito (decide o byte, não o type)', async () => {
      expect(await redesenhar(bytes([...ASSINATURA_PNG, 0, 0, 0, 13], 'sem-extensao', ''))).toEqual({ ok: true, base64: JPEG_1X1 });
    });
    it('JPEG só com a assinatura, mesmo com type errado: aceito', async () => {
      expect(await redesenhar(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 16], 'x.heic', 'image/heic'))).toEqual({ ok: true, base64: JPEG_1X1 });
    });
    it.each([
      ['vazio', []],
      ['3 bytes que não são JPEG', [1, 2, 3]],
      ['PNG cortado no meio da assinatura', [0x89, 0x50, 0x4e, 0x47]],
      ['começa como JPEG mas falta 1 byte', [0xff, 0xd8]],
    ])('arquivo %s é recusado', async (_n, b) => {
      expect(await redesenhar(bytes(b))).toEqual({ ok: false, erro: 'formato' });
      expect(createImageBitmap).not.toHaveBeenCalled();
    });
  });

  it('arquivo que diz ser JPG mas não abre como imagem: formato', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('não abre'); }));
    vi.stubGlobal('Image', class { set src(_: string) { queueMicrotask(() => (this as unknown as { onerror: () => void }).onerror()); } });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    expect(await redesenhar(arquivo('image/jpeg'))).toEqual({ ok: false, erro: 'formato' });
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
    expect(await redesenhar(arquivo('image/jpeg'))).toEqual({ ok: true, base64: JPEG_1X1 });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:y');
    expect(desenhar).toHaveBeenCalledWith(expect.anything(), -800, 0, 3200, 1131); // mais larga que a moldura: corta dos lados
  });

  it('navegador que não exporta JPEG (devolve PNG): formato, nunca sobe o PNG', async () => {
    toDataURL.mockReturnValue('data:image/png;base64,AAAA');
    expect(await redesenhar(arquivo('image/jpeg'))).toEqual({ ok: false, erro: 'formato' });
  });
});
