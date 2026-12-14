import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITS, readArtwork, validateRequest } from '../../certificate';
import { JPEG_1X1 } from '../../certificate/fixtures';
import type { Field, IpfsRequest } from '../../contracts/certificate';
import { save, readSession, clearSession } from '../../session/storage';
import { Create } from './Create';
import { fieldsDefault } from './defaults';
import { redraw } from './redraw';

vi.mock('./redraw', async (original) => {
  const real = await original<typeof import('./redraw')>();
  return { ...real, redraw: vi.fn(real.redraw) };
});

const redrawMock = vi.mocked(redraw);
const BUTTON = 'Gerar e enviar ao IPFS';
const ARTWORK_OK = { ok: true, base64: JPEG_1X1 } as const;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const CID_ARTWORK = 'Qm' + 'a1B2c3D4e5'.repeat(4) + 'a1B2'; // 46 caracteres, como um CID v0
const CID_JSON = 'bafybei' + 'x9Y8z7W6v5'.repeat(5) + 'x9'; // 59 caracteres, como um CID v1
const SUCCESS = { ok: true, cidArte: CID_ARTWORK, cidJson: CID_JSON };
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  localStorage.clear();
  clearSession();
  redrawMock.mockImplementation((await vi.importActual<typeof import('./redraw')>('./redraw')).redraw);
  fetchMock = vi.fn(async () => json(SUCCESS));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const build = () => render(<MemoryRouter><Create /></MemoryRouter>);
const submit = () => screen.getByRole('button', { name: BUTTON }) as HTMLButtonElement;
// As informações nascem fechadas (1 linha): quem quer editar abre primeiro, como o aluno faz.
const group = (label: string) => {
  const name = `Informação: ${label}`;
  if (!screen.queryByRole('group', { name })) fireEvent.click(screen.getByRole('button', { name: `Editar: ${label}` }));
  return screen.getByRole('group', { name });
};
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const code = (value = 'turma-123') => type(screen.getByLabelText('Código da turma'), value);
const content = (label: string) => within(group(label)).getByLabelText('O que aparece no certificado') as HTMLInputElement;
const checkbox = () => screen.getByLabelText('Minha arte não tem nome, RA nem foto de pessoa') as HTMLInputElement;
const awaitPreparation = () => waitFor(() => expect(screen.queryByText('Preparando a imagem…')).toBeNull());
const reasonOfButton = () => document.getElementById(submit().getAttribute('aria-describedby') ?? '')?.textContent ?? null;
const bodyOfPost = () => JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as IpfsRequest;
const svgOfPreview = () => decodeURIComponent((screen.getByAltText('Prévia do certificado') as HTMLImageElement).src.split(',').slice(1).join(','));

// redesenhar decide pela assinatura dos bytes: PNG/JPEG de verdade começam assim; os outros tipos levam texto qualquer.
const SIGNATURE: Record<string, number[]> = { 'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'image/jpeg': [0xff, 0xd8, 0xff, 0xe1] };
async function chooseFile(file: File) {
  if (!screen.queryByLabelText('Escolha a imagem')) fireEvent.click(screen.getByLabelText('Usar minha arte (PNG ou JPG)'));
  fireEvent.change(screen.getByLabelText('Escolha a imagem'), { target: { files: [file] } });
  await awaitPreparation();
}
const chooseArtwork = (type = 'image/png', name = 'a.png', contentFile = 'x') =>
  chooseFile(new File([new Uint8Array(SIGNATURE[type] ?? []), contentFile], name, { type }));

describe('moldura e padrão', () => {
  it('mostra o módulo com os 4 campos padrão, "Transferível: não" fixo e o texto padrão da descrição', () => {
    build();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Criar o certificado');
    for (const r of ['Título', 'Emissor', 'Data', 'Equipe']) expect(screen.getByRole('button', { name: `Editar: ${r}` })).toBeTruthy(); // fechadas
    expect(content('Título').value).toBe('Certificado de participação');
    expect(content('Emissor').value).toBe('ESPM');
    expect(content('Data').value).toMatch(/^[a-zç]+ de \d{4}$/);
    expect(screen.getByText(/Transferível: não/).closest('li')?.querySelector('input')).toBeNull();
    expect((screen.getByLabelText('Descrição') as HTMLTextAreaElement).value).toBe('Certificado de participação emitido pela ESPM. Este certificado não pode ser transferido.');
    expect(screen.getByText('A letra pode variar um pouco na MetaMask e no Etherscan; a posição não muda.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/metadado|\bCID\b/i);
  });

  it('com campos na Sessão, começa por eles em vez do padrão', () => {
    const c: Field = { id: 'titulo', rotulo: 'Título', valor: 'Da sessão', naImagem: true, x: 10, y: 20, tamanho: 'M', cor: 'escura' };
    save({ campos: [c] });
    build();
    expect(content('Título').value).toBe('Da sessão');
    expect(screen.queryByRole('group', { name: 'Informação: Emissor' })).toBeNull();
  });
});

describe('(a) trocar a arte desmarca a caixa (T09-07)', () => {
  it('nova escolha de arquivo desmarca a caixa e desabilita o botão', async () => {
    redrawMock.mockResolvedValue(ARTWORK_OK);
    build();
    code();
    await chooseArtwork();
    expect(submit().disabled).toBe(true); // arte sem caixa marcada
    fireEvent.click(checkbox());
    expect(checkbox().checked).toBe(true);
    expect(submit().disabled).toBe(false);
    await chooseArtwork('image/jpeg', 'b.jpg');
    expect(checkbox().checked).toBe(false);
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/Marque a caixa/);
  });

  it('voltar ao modelo e escolher outra arte também desmarca', async () => {
    redrawMock.mockResolvedValue(ARTWORK_OK);
    build();
    code();
    await chooseArtwork();
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByLabelText('Usar o modelo pronto do site'));
    expect(screen.queryByLabelText('Minha arte não tem nome, RA nem foto de pessoa')).toBeNull();
    await chooseArtwork();
    expect(checkbox().checked).toBe(false);
    expect(submit().disabled).toBe(true);
  });

  it('a caixa só existe com arte própria', () => {
    build();
    expect(screen.queryByLabelText('Minha arte não tem nome, RA nem foto de pessoa')).toBeNull();
  });
});

describe('(b) dado pessoal na hora (T09-20)', () => {
  it('desabilita o botão, mostra o motivo junto dele, destaca o campo; sem dado pessoal reabilita', () => {
    build();
    code();
    expect(submit().disabled).toBe(false);
    type(content('Equipe'), 'joao@espm.br');
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/Parece um e-mail/);
    expect(screen.getAllByText(/Parece um e-mail/).length).toBeGreaterThanOrEqual(2); // aviso + junto do botão
    expect(screen.getByRole('alert').textContent).toMatch(/Parece um e-mail/);
    expect(content('Equipe').getAttribute('aria-invalid')).toBe('true');
    expect(content('Emissor').getAttribute('aria-invalid')).toBeNull();
    type(content('Equipe'), 'Time Azul');
    expect(submit().disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(content('Equipe').getAttribute('aria-invalid')).toBeNull();
  });

  it('rótulo barrado e dado pessoal na descrição também travam', () => {
    build();
    code();
    type(within(group('Equipe')).getByLabelText('Nome do campo'), 'Nome do aluno');
    expect(submit().disabled).toBe(true);
    type(within(group('Nome do aluno')).getByLabelText('Nome do campo'), 'Equipe');
    expect(submit().disabled).toBe(false);
    type(screen.getByLabelText('Descrição'), 'CPF 123.456.789-09');
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/CPF/);
  });
});

describe('motivos do botão (um por vez)', () => {
  it('falta o código da turma', () => {
    build();
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toBe('Digite o código da turma.');
    code('   '); // só espaços não vale
    expect(submit().disabled).toBe(true);
    code();
    expect(submit().disabled).toBe(false);
    expect(submit().getAttribute('aria-describedby')).toBeNull();
  });

  it('arte própria sem arquivo escolhido', () => {
    build();
    code();
    fireEvent.click(screen.getByLabelText('Usar minha arte (PNG ou JPG)'));
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toBe('Escolha o arquivo da sua arte.');
  });

  it('só um botão principal na tela', () => {
    build();
    expect(document.querySelectorAll('.botao-principal').length).toBe(1);
  });
});

describe('(c) montarSvg lançando não quebra a tela', () => {
  it('arte inválida: aviso na prévia, botão desabilitado, sem exceção', async () => {
    redrawMock.mockResolvedValue({ ok: true, base64: 'AAAA' }); // base64 válido, mas não é PNG/JPEG: montarSvg lança
    build();
    code();
    await chooseArtwork();
    fireEvent.click(checkbox());
    expect(screen.getByRole('alert').textContent).toMatch(/não é um PNG ou JPG válido/);
    expect(screen.getByRole('alert').textContent).toMatch(/escolha a imagem de novo/i);
    expect(screen.queryByAltText('Prévia do certificado')).toBeNull();
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/Escolha a imagem de novo/);
    redrawMock.mockResolvedValue(ARTWORK_OK);
    await chooseArtwork('image/jpeg', 'b.jpg');
    expect(screen.queryByAltText('Prévia do certificado')).not.toBeNull();
  });
});

describe('(d) cor clara sobre o modelo', () => {
  const clara = (label: string) => fireEvent.change(within(group(label)).getByLabelText('Cor'), { target: { value: 'clara' } });
  it('avisa (sem travar) com o modelo; com arte própria o aviso some', async () => {
    redrawMock.mockResolvedValue(ARTWORK_OK);
    build();
    code();
    expect(screen.queryByText(/está em cor clara/)).toBeNull();
    clara('Emissor');
    expect(screen.getByText(/O texto “Emissor” está em cor clara e some no fundo claro do modelo\. Troque para a cor escura ou use uma arte escura\./)).toBeTruthy();
    expect(group('Emissor').className).toContain('criar-campo-atencao');
    expect(submit().disabled).toBe(false); // avisa, não trava
    await chooseArtwork();
    expect(screen.queryByText(/está em cor clara/)).toBeNull();
  });

  it('campo fora da imagem não avisa', () => {
    build();
    clara('Emissor');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar na imagem: Emissor' }));
    expect(screen.queryByText(/está em cor clara/)).toBeNull();
  });
});

describe('envio', () => {
  it('(e)(m) código da turma com espaços vai aparado; o corpo passa em validarPedido', async () => {
    build();
    code('  abc  ');
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/ipfs');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const body = bodyOfPost();
    expect(body.codigoTurma).toBe('abc');
    expect(body.nome).toBe('Certificado de participação');
    expect(body.fundo).toEqual({ tipo: 'modelo' });
    expect(body.campos).toHaveLength(4);
    expect(validateRequest(body).ok).toBe(true);
  });

  it('(f) arte própria: base64 sem "data:", passa em lerArte, é o que o canvas desenhou (não o original) e o canvas é 1600×1131', async () => {
    const sizes: [number, number][] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
      sizes.push([this.width, this.height]);
      return `data:image/jpeg;base64,${JPEG_1X1}`;
    });
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3000, height: 2000, close: vi.fn() })));
    build();
    code();
    await chooseArtwork('image/jpeg', 'foto.jpg', 'EXIF-GPS-LOCALIZACAO-SECRETA');
    fireEvent.click(checkbox());
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    const body = bodyOfPost();
    expect(body.fundo.tipo).toBe('arte');
    const b64 = body.fundo.tipo === 'arte' ? body.fundo.base64 : '';
    expect(b64.startsWith('data:')).toBe(false);
    expect(readArtwork(b64).ok).toBe(true);
    expect(b64).toBe(JPEG_1X1);
    expect(atob(b64)).not.toContain('EXIF-GPS');
    expect(JSON.stringify(body)).not.toContain('EXIF-GPS');
    expect(sizes).toEqual([[1600, 1131]]);
    expect(validateRequest(body).ok).toBe(true);
  });

  it.each([['image/heic', 'foto.heic'], ['image/gif', 'a.gif'], ['image/webp', 'a.webp'], ['application/pdf', 'a.pdf']])(
    '(f) %s é recusado com a mensagem do formato e nada é enviado', async (type, name) => {
      build();
      code();
      await chooseArtwork(type, name);
      expect(screen.getByText('Esse formato não funciona. Exporte a imagem como JPG ou PNG e escolha de novo.')).toBeTruthy();
      expect(submit().disabled).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
    });

  it('(f) imagem pesada demais: erro com próximo passo', async () => {
    redrawMock.mockResolvedValue({ ok: false, erro: 'pesada' });
    build();
    await chooseArtwork();
    expect(screen.getByText('A imagem é pesada demais. Escolha uma menor.')).toBeTruthy();
  });

  it('(g) resposta que não é JSON, corpo vazio, rede caindo e tempo viram mensagem tratada; a tela segue de pé', async () => {
    const cases: [string, () => Promise<Response>][] = [
      ['HTML 500', async () => new Response('<html>Internal Server Error</html>', { status: 500 })],
      ['vazio', async () => new Response('', { status: 502 })],
      ['JSON sem ok', async () => json({ qualquer: 1 })],
      ['sem rede', async () => { throw new TypeError('Failed to fetch'); }],
      ['tempo', async () => { throw new DOMException('aborted', 'AbortError'); }],
    ];
    build();
    code();
    for (const [, response] of cases) {
      fetchMock.mockImplementationOnce(response);
      fireEvent.click(submit());
      const alert = await screen.findByText('Não consegui falar com o servidor de envio.');
      expect(alert.closest('[role="alert"]')?.textContent).toContain('Confira a internet e tente de novo; se repetir, avise a equipe.');
      expect(document.body.textContent).not.toMatch(/Internal Server Error|Algo deu errado/);
      expect(submit().disabled).toBe(false); // pode tentar de novo
      cleanup();
      build();
      code();
    }
    expect(fetchMock).toHaveBeenCalledTimes(cases.length);
  });

  const MAP: [string, string, string][] = [
    ['codigo-invalido', 'Confira o código da turma com a equipe e digite de novo.', 'O código da turma não confere.'],
    ['envio-encerrado', 'Fale com a equipe.', 'O prazo de envio acabou.'],
    ['arte-invalida', 'Escolha a imagem de novo; se repetir, exporte como JPG.', 'O servidor não aceitou a imagem.'],
    ['arte-grande', 'Escolha uma menor.', 'A imagem é pesada.'],
    ['dado-pessoal', 'Tire o dado pessoal e tente de novo.', 'Parece um CPF. O certificado é público: não coloque dado de aluno.'],
    ['campos-invalidos', 'Corrija o campo marcado e tente de novo.', 'O valor pode ter até 120 caracteres.'],
    ['pinata-falhou', 'Espere um minuto e clique de novo.', 'O serviço que guarda os arquivos falhou.'],
    ['limite-atingido', 'Avise a equipe; não adianta tentar de novo.', 'O limite de envios desta turma acabou.'],
    ['erro-novo-do-servidor', 'Tente de novo; se repetir, avise a equipe.', 'O envio não funcionou.'],
  ];
  it.each(MAP)('(h) %s → mensagem com próximo passo, campo destacado e nenhum código mostrado', async (error, step, text) => {
    fetchMock.mockImplementation(async () => json({ ok: false, erro: error, detalhe: text, campoId: 'emissor' }, 400));
    build();
    code();
    fireEvent.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(text);
    expect(alert.textContent).toContain(step);
    expect(alert.textContent).not.toMatch(/\bCID\b/);
    expect(screen.queryByText('Código da arte')).toBeNull(); // limite: o servidor não devolve código quando falha
    if (error === 'dado-pessoal' || error === 'campos-invalidos') {
      expect(content('Emissor').getAttribute('aria-invalid')).toBe('true');
    }
    expect(submit().disabled).toBe(false);
  });

  it('(i) sucesso: grava arte (gerada, não conferida) e campos na Sessão; mostra os 2 códigos com Copiar e o link para /publicar', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    build();
    type(content('Emissor'), 'Finance ESPM');
    code();
    fireEvent.click(submit());
    await screen.findByText('Pronto! Guarde estes códigos: não precisa enviar de novo.');
    const s = readSession();
    expect(s.arte).toEqual({ cidArte: CID_ARTWORK, cidJson: CID_JSON, origem: 'gerada', conferida: false });
    expect(s.campos).toEqual(bodyOfPost().campos);
    expect(s.campos?.find((c) => c.id === 'emissor')?.valor).toBe('Finance ESPM');
    expect(localStorage.getItem('espm.sessao.v1')).not.toContain('turma-123'); // o código da turma nunca é guardado
    expect(screen.getByText('Código da arte')).toBeTruthy();
    expect(screen.getByText('Código do certificado')).toBeTruthy();
    expect(screen.getByText(CID_ARTWORK)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código da arte' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(CID_ARTWORK));
    await screen.findByText('Copiado');
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código do certificado' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(CID_JSON));
    const link = screen.getByRole('link', { name: 'Próximo: publicar o contrato' });
    expect(link.getAttribute('href')).toBe('/publicar');
    expect(link.className).not.toContain('botao-principal');
    expect(submit().disabled).toBe(true); // não gasta cota de novo
    expect(reasonOfButton()).toMatch(/Já enviado/);
  });

  it('(i) copiar que falha: avisa "Copie à mão"', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('negado')) }, configurable: true });
    build();
    code();
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código da arte' }));
    await screen.findByText(/Copie à mão/);
  });

  it('(i) depois do sucesso, mudar algo faz o resultado sumir e reabilita o botão (a Sessão só troca em novo sucesso)', async () => {
    build();
    code();
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    type(content('Equipe'), 'Time Azul');
    expect(screen.queryByText(/Pronto!/)).toBeNull();
    // o resultado da visita some; o envio anterior segue guardado na Sessão e reaparece no bloco "já guardados" (comportamento de propósito, T09-26)
    expect(screen.getByText('Códigos já guardados neste computador')).toBeTruthy();
    expect(screen.getAllByText('Código da arte')).toHaveLength(1);
    expect(submit().disabled).toBe(false);
    expect(readSession().arte?.cidArte).toBe(CID_ARTWORK);
  });

  it('(i) erro não grava nada na Sessão', async () => {
    fetchMock.mockImplementation(async () => json({ ok: false, erro: 'pinata-falhou', detalhe: '' }, 502));
    build();
    code();
    fireEvent.click(submit());
    await screen.findByRole('alert');
    expect(readSession().arte).toBeUndefined();
    expect(readSession().campos).toBeUndefined();
  });

  it('(j) duplo clique no mesmo instante = 1 POST', async () => {
    let drop: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { drop = ok; }));
    build();
    code();
    const b = submit();
    act(() => { b.click(); b.click(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toBe('Enviando… aguarde.');
    await act(async () => { drop(json(SUCCESS)); });
    await screen.findByText(/Pronto!/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('(k) arrastar e setas', () => {
  const alca = (label: string) => screen.getByRole('button', { name: new RegExp(`^Mover: ${label}, x `) });
  const position = (label: string) => { const e = alca(label); return [e.style.left, e.style.top]; };
  function simulateCheckbox() {
    const previewCheckbox = document.querySelector('.criar-previa-caixa') as HTMLElement;
    vi.spyOn(previewCheckbox, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, width: 400, height: 200, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) });
  }

  it('o ponteiro vira % do retângulo da prévia, limitado a 0-100 e com 1 casa; solto, não segue', () => {
    build();
    simulateCheckbox();
    const a = alca('Emissor');
    fireEvent.pointerDown(a, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 300, clientY: 100 });
    expect(position('Emissor')).toEqual(['50%', '25%']);
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 233, clientY: 77 }); // (233-100)/400 = 33,25 → 33,3 ; (77-50)/200 = 13,5
    expect(position('Emissor')).toEqual(['33.3%', '13.5%']);
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 9999, clientY: -500 });
    expect(position('Emissor')).toEqual(['100%', '0%']);
    fireEvent.pointerMove(a, { pointerId: 1, clientX: -9999, clientY: 9999 });
    expect(position('Emissor')).toEqual(['0%', '100%']);
    fireEvent.pointerUp(a, { pointerId: 1 });
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 300, clientY: 100 });
    expect(position('Emissor')).toEqual(['0%', '100%']);
    expect(position('Título')).toEqual(['50%', '28%']); // os outros não se mexem
  });

  it('mover sem apertar antes não faz nada', () => {
    build();
    simulateCheckbox();
    fireEvent.pointerMove(alca('Emissor'), { pointerId: 1, clientX: 300, clientY: 100 });
    expect(position('Emissor')).toEqual(['50%', '42%']);
  });

  it('setas movem 1%, Shift move 5%, nunca sai de 0-100; a alça seleciona o campo na lista', () => {
    build();
    const a = alca('Emissor');
    fireEvent.focus(a);
    expect(group('Emissor').className).toContain('criar-campo-ativo');
    expect(screen.getByRole('button', { name: 'Editar: Título' }).closest('li')?.className).not.toContain('criar-campo-ativo'); // as outras seguem fechadas
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(position('Emissor')).toEqual(['51%', '42%']);
    fireEvent.keyDown(a, { key: 'ArrowLeft', shiftKey: true });
    fireEvent.keyDown(a, { key: 'ArrowLeft', shiftKey: true });
    expect(position('Emissor')).toEqual(['41%', '42%']);
    fireEvent.keyDown(a, { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(a, { key: 'ArrowUp' });
    expect(position('Emissor')).toEqual(['41%', '46%']);
    for (let i = 0; i < 30; i++) fireEvent.keyDown(a, { key: 'ArrowUp', shiftKey: true });
    expect(position('Emissor')[1]).toBe('0%');
    for (let i = 0; i < 30; i++) fireEvent.keyDown(a, { key: 'ArrowRight', shiftKey: true });
    expect(position('Emissor')[0]).toBe('100%'); // 41 + 150 limitado a 100
  });
});

describe('(l) campos', () => {
  it('apagar: some o campo; o Título não pode ser apagado', () => {
    build();
    for (const r of ['Título', 'Emissor', 'Data', 'Equipe']) group(r); // abre para poder apagar
    fireEvent.click(screen.getByRole('button', { name: 'Apagar: Equipe' }));
    expect(screen.queryByRole('group', { name: 'Informação: Equipe' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Apagar: Título' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/O título é obrigatório/)).toBeTruthy();
    for (const r of ['Emissor', 'Data']) fireEvent.click(screen.getByRole('button', { name: `Apagar: ${r}` }));
    expect(screen.getAllByRole('group').filter((g) => g.className.includes('criar-campo'))).toHaveLength(1); // sobra só o Título
  });

  it('adicionar vai até 10; no 10º o botão desabilita com o motivo; ids estáveis e únicos (a-z0-9-)', () => {
    build();
    code();
    const more = () => screen.getByRole('button', { name: '+ Adicionar informação' }) as HTMLButtonElement;
    for (let i = 0; i < 6; i++) fireEvent.click(more());
    expect(more().disabled).toBe(true);
    expect(screen.getByText(/limite de 10 informações/)).toBeTruthy();
    expect(more().getAttribute('aria-describedby')).toBe('criar-limite');
    group('Informação 3');
    fireEvent.click(screen.getByRole('button', { name: 'Apagar: Informação 3' }));
    expect(more().disabled).toBe(false);
    fireEvent.click(more());
    fireEvent.click(submit());
    return waitFor(() => {
      const ids = bodyOfPost().campos.map((c) => c.id);
      expect(ids).toHaveLength(LIMITS.camposMax);
      expect(new Set(ids).size).toBe(10);
      expect(ids.every((id) => /^[a-z0-9-]{1,32}$/.test(id))).toBe(true);
      expect(validateRequest(bodyOfPost()).ok).toBe(true);
    });
  });

  it('👁 liga/desliga "na imagem": aria-pressed, a alça e o texto da prévia somem; o campo continua no pedido', async () => {
    build();
    code();
    group('Emissor');
    const eye = screen.getByRole('button', { name: 'Mostrar na imagem: Emissor' });
    expect(eye.getAttribute('aria-pressed')).toBe('true');
    expect(svgOfPreview()).toContain('>ESPM<');
    fireEvent.click(eye);
    expect(eye.getAttribute('aria-pressed')).toBe('false');
    expect(svgOfPreview()).not.toContain('>ESPM<');
    expect(screen.queryByRole('button', { name: /^Mover: Emissor, x / })).toBeNull();
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    const issuer = bodyOfPost().campos.find((c) => c.id === 'emissor');
    expect(issuer).toMatchObject({ valor: 'ESPM', naImagem: false });
  });

  it('tamanho P/M/G e cor clara/escura entram no pedido e na prévia', async () => {
    build();
    code();
    fireEvent.change(within(group('Emissor')).getByLabelText('Tamanho'), { target: { value: 'G' } });
    fireEvent.change(within(group('Data')).getByLabelText('Cor'), { target: { value: 'clara' } });
    expect(svgOfPreview().match(/font-size="88"/g)).toHaveLength(2); // Título e Emissor
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    const c = bodyOfPost().campos;
    expect(c.find((x) => x.id === 'emissor')?.tamanho).toBe('G');
    expect(c.find((x) => x.id === 'data')?.cor).toBe('clara');
  });

  it('Título é obrigatório: vazio trava o botão, mostra o motivo e marca o campo', () => {
    build();
    code();
    type(content('Título'), '   ');
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/título precisa ter de 1 a 80/);
    expect(content('Título').getAttribute('aria-invalid')).toBe('true');
    type(content('Título'), 'Meu certificado');
    expect(submit().disabled).toBe(false);
  });

  it('rótulo "Transferível" (qualquer caixa/acento) é avisado antes e trava o envio', () => {
    build();
    code();
    const name = within(group('Equipe')).getByLabelText('Nome do campo');
    for (const r of ['Transferível', 'TRANSFERIVEL', ' transferivel ']) {
      type(name, r);
      expect(submit().disabled).toBe(true);
      expect(reasonOfButton()).toMatch(/“Transferível” é reservado/);
      expect(name.getAttribute('aria-invalid')).toBe('true');
    }
    type(name, 'Equipe');
    expect(submit().disabled).toBe(false);
  });

  it('respeita os limites dos campos de texto (nome 40, conteúdo 120, título 80, descrição 300)', () => {
    build();
    expect(within(group('Emissor')).getByLabelText('Nome do campo').getAttribute('maxlength')).toBe('40');
    expect(content('Emissor').getAttribute('maxlength')).toBe('120');
    expect(content('Título').getAttribute('maxlength')).toBe('80');
    expect(screen.getByLabelText('Descrição').getAttribute('maxlength')).toBe('300');
  });
});

const ARTWORK_SAVED = { cidArte: CID_ARTWORK, cidJson: CID_JSON, origem: 'gerada', conferida: false } as const;
const NOTICE_QUOTA = 'Você já enviou antes. Enviar de novo cria códigos novos e gasta mais uma cota do envio da turma. Só envie de novo se mudou a arte ou as informações.';

describe('(1) os códigos voltam depois de recarregar (T09-26)', () => {
  it('Sessão com arte: mostra os 2 códigos com Copiar, o aviso da cota e o link, sem chamar a rede; recarregar não os perde', () => {
    save({ arte: ARTWORK_SAVED });
    const { unmount } = build();
    for (let time = 0; time < 2; time++) { // 2ª vez = desmontar e montar de novo, como recarregar a página
      expect(screen.getByRole('heading', { name: 'Códigos já guardados neste computador' })).toBeTruthy();
      expect(screen.getByText('Código da arte')).toBeTruthy();
      expect(screen.getByText('Código do certificado')).toBeTruthy();
      expect(screen.getByText(CID_ARTWORK)).toBeTruthy();
      expect(screen.getByText(CID_JSON)).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Copiar código da arte' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Copiar código do certificado' })).toBeTruthy();
      expect(screen.getByText(NOTICE_QUOTA)).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Próximo: publicar o contrato' }).getAttribute('href')).toBe('/publicar');
      if (time === 0) { unmount(); build(); }
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/Pronto!/)).toBeNull();
  });

  it('o Copiar do bloco guardado copia o código', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    save({ arte: ARTWORK_SAVED });
    build();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código do certificado' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(CID_JSON));
  });

  it('sem arte na Sessão, o bloco não aparece', () => {
    build();
    expect(screen.queryByText('Códigos já guardados neste computador')).toBeNull();
    expect(screen.queryByText('Código da arte')).toBeNull();
    expect(screen.queryByText(NOTICE_QUOTA)).toBeNull();
  });

  it('depois de enviar com sucesso aparece UM bloco só, com os códigos novos (não os guardados antes)', async () => {
    save({ arte: { ...ARTWORK_SAVED, cidArte: 'Qm' + 'z'.repeat(44), cidJson: 'Qm' + 'y'.repeat(44) } });
    build();
    code();
    expect(screen.getByText('Qm' + 'z'.repeat(44))).toBeTruthy();
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    expect(screen.queryByText('Códigos já guardados neste computador')).toBeNull();
    expect(screen.queryByText(NOTICE_QUOTA)).toBeNull();
    expect(screen.getAllByText('Código da arte')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Próximo: publicar o contrato' })).toHaveLength(1);
    expect(screen.getByText(CID_ARTWORK)).toBeTruthy();
    expect(screen.queryByText('Qm' + 'z'.repeat(44))).toBeNull();
  });

  it('um erro de envio não esconde os códigos guardados', async () => {
    save({ arte: ARTWORK_SAVED });
    fetchMock.mockImplementation(async () => json({ ok: false, erro: 'pinata-falhou', detalhe: '' }, 502));
    build();
    code();
    fireEvent.click(submit());
    await screen.findByRole('alert');
    expect(screen.getByText('Códigos já guardados neste computador')).toBeTruthy();
  });
});

describe('(2) código que o servidor devolve é conferido antes de aceitar (T09-23)', () => {
  const HOSTILES: [string, Record<string, unknown>, string[]][] = [
    ['cidArte com <script>', { cidArte: '<script>alert(1)</script>', cidJson: CID_JSON }, ['<script>alert(1)</script>']],
    ['cidJson com caminho', { cidArte: CID_ARTWORK, cidJson: '../../etc/passwd' }, ['../../etc/passwd']],
    ['CID vazio', { cidArte: '', cidJson: CID_JSON }, []],
    ['número em vez de texto', { cidArte: 12345678, cidJson: CID_JSON }, ['12345678']],
    ['texto de 5 000 caracteres', { cidArte: CID_ARTWORK, cidJson: 'Qm' + 'k'.repeat(4998) }, ['kkkkkkkkkk']],
    ['CID curto ("abc")', { cidArte: 'abc', cidJson: CID_JSON }, ['abc']],
    ['CID curto ("bafyfalso1")', { cidArte: CID_ARTWORK, cidJson: 'bafyfalso1' }, ['bafyfalso1']],
  ];
  it.each(HOSTILES)('200 com %s → erro tratado, nada na Sessão, nada do valor na tela', async (_n, body, forbidden) => {
    fetchMock.mockImplementation(async () => json({ ok: true, ...body }));
    build();
    code();
    fireEvent.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('O servidor devolveu um código que não parece certo. Não use esse código.');
    expect(alert.textContent).toContain('Tente de novo; se repetir, avise a equipe.');
    expect(screen.queryByText(/Pronto!/)).toBeNull();
    expect(screen.queryByText('Código da arte')).toBeNull();
    expect(document.querySelectorAll('script')).toHaveLength(0);
    for (const v of forbidden) expect(document.body.textContent).not.toContain(v);
    expect(document.body.innerHTML).not.toContain('<script');
    expect(readSession().arte).toBeUndefined();
    expect(readSession().campos).toBeUndefined();
    expect(localStorage.getItem('espm.sessao.v1') ?? '').not.toMatch(/script|passwd/);
    expect(submit().disabled).toBe(false); // pode tentar de novo
  });
});

describe('(3) recusar arquivo novo não deixa a arte velha viva', () => {
  it('arte boa e depois um GIF: prévia volta ao modelo, caixa desmarcada, botão travado e NADA é enviado', async () => {
    redrawMock.mockResolvedValueOnce(ARTWORK_OK).mockResolvedValueOnce({ ok: false, erro: 'formato' });
    build();
    code();
    await chooseArtwork();
    fireEvent.click(checkbox());
    expect(svgOfPreview()).toContain(JPEG_1X1); // a arte boa está na prévia
    expect(submit().disabled).toBe(false);
    await chooseArtwork('image/gif', 'b.gif');
    expect(screen.getByText('Esse formato não funciona. Exporte a imagem como JPG ou PNG e escolha de novo.')).toBeTruthy();
    expect(svgOfPreview()).not.toContain(JPEG_1X1); // a arte antiga saiu da prévia
    expect(checkbox().checked).toBe(false);
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toBe('Escolha o arquivo da sua arte.');
    fireEvent.click(checkbox()); // marcar de novo não reabre o envio com a arte velha
    expect(submit().disabled).toBe(true);
    fireEvent.click(submit());
    fireEvent.submit(submit().closest('form') as HTMLFormElement);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('arte boa e depois uma imagem pesada demais: mesma coisa', async () => {
    redrawMock.mockResolvedValueOnce(ARTWORK_OK).mockResolvedValueOnce({ ok: false, erro: 'pesada' });
    build();
    code();
    await chooseArtwork();
    fireEvent.click(checkbox());
    await chooseArtwork('image/jpeg', 'c.jpg');
    expect(screen.getByText('A imagem é pesada demais. Escolha uma menor.')).toBeTruthy();
    expect(svgOfPreview()).not.toContain(JPEG_1X1);
    fireEvent.click(checkbox());
    fireEvent.submit(submit().closest('form') as HTMLFormElement);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('(4) travar a edição durante o envio (B1)', () => {
  it('com o POST pendente, campos, descrição, código, alças e demais controles ficam desabilitados; no fim o resultado fica e a edição volta', async () => {
    let drop: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { drop = ok; }));
    build();
    code();
    const locked = () => [
      content('Equipe'), content('Título'), within(group('Emissor')).getByLabelText('Nome do campo'),
      screen.getByLabelText('Descrição'), screen.getByLabelText('Código da turma'),
      screen.getByRole('button', { name: /^Mover: Emissor, x / }),
      within(group('Emissor')).getByLabelText('Tamanho'), within(group('Emissor')).getByLabelText('Cor'),
      screen.getByRole('button', { name: 'Mostrar na imagem: Emissor' }), screen.getByRole('button', { name: 'Apagar: Emissor' }),
      screen.getByRole('button', { name: '+ Adicionar informação' }),
      screen.getByLabelText('Usar o modelo pronto do site'), screen.getByLabelText('Usar minha arte (PNG ou JPG)'),
    ];
    expect(locked().every((el) => !el.matches(':disabled'))).toBe(true);
    fireEvent.click(submit());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(locked().map((el) => el.matches(':disabled'))).toEqual(locked().map(() => true));
    expect(submit().closest('fieldset')).toBeNull(); // o botão fica fora do bloqueio
    await act(async () => { drop(json(SUCCESS)); });
    await screen.findByText(/Pronto!/);
    expect(locked().every((el) => !el.matches(':disabled'))).toBe(true);
    expect(screen.getByText(/Pronto!/)).toBeTruthy(); // o resultado continua na tela
    type(content('Equipe'), 'Time Azul'); // e a edição voltou
    expect(content('Equipe').value).toBe('Time Azul');
  });
});

describe('(7) trocar a arte desmarca a caixa também para a arte que o aluno não viu (T09-07)', () => {
  function swapPending() {
    let resolver: (r: typeof ARTWORK_OK) => void = () => undefined;
    redrawMock.mockResolvedValueOnce(ARTWORK_OK).mockImplementationOnce(() => new Promise((ok) => { resolver = ok; }));
    return (r = ARTWORK_OK) => act(async () => { resolver(r); });
  }
  const fileB = () => new File([new Uint8Array(SIGNATURE['image/jpeg']), 'y'], 'b.jpg', { type: 'image/jpeg' });

  it('durante "Preparando a imagem…" a caixa fica travada; ao fim volta desmarcada, o envio fica bloqueado e só marcar de novo libera', async () => {
    const finish = swapPending();
    build();
    code();
    await chooseArtwork();
    fireEvent.click(checkbox());
    expect(submit().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Escolha a imagem'), { target: { files: [fileB()] } });
    expect(screen.getByText('Preparando a imagem…')).toBeTruthy();
    expect(checkbox().disabled).toBe(true); // (a)
    expect(checkbox().checked).toBe(false);
    await finish();
    await awaitPreparation();
    expect(checkbox().disabled).toBe(false);
    expect(checkbox().checked).toBe(false); // (b)
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/Marque a caixa/);
    fireEvent.submit(submit().closest('form') as HTMLFormElement);
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(checkbox());
    expect(submit().disabled).toBe(false);
  });

  it('(b) sozinho: marcação que sobrou durante o preparo é desfeita no fim do carregamento (arte nova e recusa)', async () => {
    for (const final of [ARTWORK_OK, { ok: false, erro: 'pesada' } as never]) {
      cleanup();
      const finish = swapPending();
      build();
      code();
      await chooseArtwork();
      fireEvent.change(screen.getByLabelText('Escolha a imagem'), { target: { files: [fileB()] } });
      // força a marcação que o QA mediu (jsdom marca até caixa desabilitada; o (a) é provado no teste acima pelo disabled)
      fireEvent.click(checkbox());
      await finish(final);
      await awaitPreparation();
      expect(checkbox().checked).toBe(false);
    }
  });
});

describe('(8) alça desabilitada não arrasta durante o envio (D1)', () => {
  it('com o POST pendente, pointerDown+pointerMove não movem nem ativam a alça; depois do envio, arrastar volta', async () => {
    let drop: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { drop = ok; }));
    build();
    code();
    const previewCheckbox = document.querySelector('.criar-previa-caixa') as HTMLElement;
    vi.spyOn(previewCheckbox, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    const alca = () => screen.getByRole('button', { name: /^Mover: Emissor, x / });
    const antes = alca().getAttribute('aria-label');
    fireEvent.click(submit());
    expect(alca().matches(':disabled')).toBe(true);
    fireEvent.pointerDown(alca(), { pointerId: 1, clientX: 133, clientY: 27 });
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 133, clientY: 27 });
    expect(alca().getAttribute('aria-label')).toBe(antes);
    expect(alca().className).not.toContain('criar-alca-ativa');
    await act(async () => { drop(json(SUCCESS)); });
    await screen.findByText(/Pronto!/);
    fireEvent.pointerDown(alca(), { pointerId: 1, clientX: 133, clientY: 27 });
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 133, clientY: 27 });
    expect(alca().getAttribute('aria-label')).toBe('Mover: Emissor, x 33%, y 14%');
    expect(alca().className).toContain('criar-alca-ativa');
  });

  // T09-36/37: o arrasto COMEÇA antes do envio; a captura do ponteiro continua entregando movimento com o botão desabilitado
  it('arrasto começado ANTES de enviar e continuado durante o envio não move a alça nem muda a prévia, e não retoma depois', async () => {
    let drop: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { drop = ok; }));
    build();
    code();
    const previewCheckbox = document.querySelector('.criar-previa-caixa') as HTMLElement;
    vi.spyOn(previewCheckbox, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    const alca = () => screen.getByRole('button', { name: /^Mover: Emissor, x / });
    const initial = alca().getAttribute('aria-label');
    fireEvent.pointerDown(alca(), { pointerId: 1, clientX: 100, clientY: 50 });
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 120, clientY: 60 });
    const inSubmission = alca().getAttribute('aria-label');
    expect(inSubmission).not.toBe(initial); // o arrasto antes do envio funcionou
    const previewInSubmission = previewCheckbox.innerHTML;
    fireEvent.click(submit());
    expect(alca().matches(':disabled')).toBe(true);
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 40, clientY: 20 }); // continua arrastando durante o envio
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 10, clientY: 10 });
    expect(alca().getAttribute('aria-label')).toBe(inSubmission);
    expect(previewCheckbox.innerHTML).toBe(previewInSubmission);
    await act(async () => { drop(json(SUCCESS)); });
    await screen.findByText(/Pronto!/);
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 10, clientY: 10 }); // o arrasto foi solto: sem pointerDown novo, nada se move
    expect(alca().getAttribute('aria-label')).toBe(inSubmission);
    expect(screen.getByText(/Pronto!/)).toBeTruthy();
  });
  // T09-36 (c2): o arrasto começa antes do envio e NÃO há movimento durante ele; o movimento só vem depois da resposta
  it('segura a alça, envia sem mover, e só mexe depois da resposta: a alça não pula e o Pronto! fica', async () => {
    let drop: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { drop = ok; }));
    build();
    code();
    const previewCheckbox = document.querySelector('.criar-previa-caixa') as HTMLElement;
    vi.spyOn(previewCheckbox, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    const alca = () => screen.getByRole('button', { name: /^Mover: Emissor, x / });
    fireEvent.pointerDown(alca(), { pointerId: 1, clientX: 100, clientY: 50 });
    const inSubmission = alca().getAttribute('aria-label');
    fireEvent.click(submit()); // sem nenhum pointerMove
    expect(alca().matches(':disabled')).toBe(true);
    await act(async () => { drop(json(SUCCESS)); });
    await screen.findByText(/Pronto!/);
    fireEvent.pointerMove(alca(), { pointerId: 1, clientX: 10, clientY: 10 });
    expect(alca().getAttribute('aria-label')).toBe(inSubmission);
    expect(screen.getByText(/Pronto!/)).toBeTruthy();
  });
});

describe('(5) dado pessoal na descrição destaca a descrição (T09-20)', () => {
  const checked = () => [...document.querySelectorAll('[aria-invalid="true"]')];
  it('e-mail na descrição: aria-invalid, motivo ligado por aria-describedby, nenhum campo da lista marcado, botão travado; tirar o e-mail limpa tudo', () => {
    build();
    code();
    const description = screen.getByLabelText('Descrição');
    type(description, 'Fale com aluno@espm.br');
    expect(description.getAttribute('aria-invalid')).toBe('true');
    const reason = document.getElementById(description.getAttribute('aria-describedby') ?? '');
    expect(reason?.textContent).toMatch(/Parece um e-mail/);
    expect(reason?.className).toContain('ui-campo-erro');
    expect(checked()).toEqual([description]); // nenhum campo da lista
    expect(submit().disabled).toBe(true);
    expect(reasonOfButton()).toMatch(/Parece um e-mail/);
    type(description, 'Certificado de participação.');
    expect(description.getAttribute('aria-invalid')).toBeNull();
    expect(description.getAttribute('aria-describedby')).toBeNull();
    expect(document.getElementById('criar-descricao-erro')).toBeNull();
    expect(checked()).toEqual([]);
    expect(submit().disabled).toBe(false);
  });

  it('dado pessoal num campo da lista marca o campo e NÃO a descrição', () => {
    build();
    type(content('Equipe'), 'joao@espm.br');
    expect(screen.getByLabelText('Descrição').getAttribute('aria-invalid')).toBeNull();
    expect(content('Equipe').getAttribute('aria-invalid')).toBe('true');
  });
});

describe('(6) alça acessível (T09-19)', () => {
  const alca = (label: string) => screen.getByRole('button', { name: new RegExp(`^Mover: ${label}, x `) });
  it('o nome acessível traz a posição arredondada e muda a cada movimento', () => {
    build();
    expect(screen.getByRole('button', { name: 'Mover: Título, x 50%, y 28%' })).toBeTruthy();
    fireEvent.keyDown(alca('Título'), { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(alca('Título'), { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: 'Mover: Título, x 49%, y 33%' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Mover: Título, x 50%, y 28%' })).toBeNull();
  });

  it('arrastar com decimais mostra o valor arredondado no nome', () => {
    build();
    const previewCheckbox = document.querySelector('.criar-previa-caixa') as HTMLElement;
    vi.spyOn(previewCheckbox, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 200, right: 400, bottom: 200, x: 0, y: 0, toJSON: () => ({}) });
    const a = alca('Emissor');
    fireEvent.pointerDown(a, { pointerId: 1, clientX: 133, clientY: 27 });
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 133, clientY: 27 }); // 33,25 % ; 13,5 %
    expect(screen.getByRole('button', { name: 'Mover: Emissor, x 33%, y 14%' })).toBeTruthy();
  });

  it.each(['Home', 'End', 'PageUp', 'PageDown'])('%s não rola a página (preventDefault) e não move o campo', (tecla) => {
    build();
    const a = alca('Emissor');
    expect(fireEvent.keyDown(a, { key: tecla })).toBe(false); // false = cancelado
    expect(a.getAttribute('aria-label')).toBe('Mover: Emissor, x 50%, y 42%');
  });

  it.each(['a', 'Tab', 'Enter', ' '])('a tecla "%s" NÃO é cancelada', (tecla) => {
    build();
    expect(fireEvent.keyDown(alca('Emissor'), { key: tecla })).toBe(true);
  });

  it('as setas continuam canceladas (movem o campo)', () => {
    build();
    expect(fireEvent.keyDown(alca('Emissor'), { key: 'ArrowUp' })).toBe(false);
  });
});

describe('(7) Enter no código da turma envia (T09-21)', () => {
  const form = () => submit().closest('form') as HTMLFormElement;
  // O jsdom não faz o "envio implícito" do Enter; o navegador faz: se o formulário tem botão de enviar HABILITADO, ele o aciona.
  // O helper imita isso (keyDown + requestSubmit), então Enter em campo fora do formulário nunca envia e Enter com o botão travado também não.
  function enter(el: HTMLElement) {
    const livre = fireEvent.keyDown(el, { key: 'Enter', code: 'Enter' });
    const form = (el as HTMLInputElement).form;
    const defaults = form?.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (livre && form && defaults && !defaults.disabled) form.requestSubmit();
  }

  it('pedido válido: submit do formulário = 1 POST', async () => {
    build();
    code();
    fireEvent.submit(form());
    await screen.findByText(/Pronto!/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('pedido válido: Enter no campo do código = 1 POST', async () => {
    build();
    code();
    enter(screen.getByLabelText('Código da turma'));
    await screen.findByText(/Pronto!/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('o formulário só cobre o card de envio: Enter em outro campo não envia', () => {
    build();
    code();
    expect(form().contains(screen.getByLabelText('Código da turma'))).toBe(true);
    for (const el of [content('Título'), screen.getByLabelText('Descrição'), within(group('Emissor')).getByLabelText('Nome do campo')]) {
      expect(form().contains(el)).toBe(false);
      enter(el);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('com bloqueio (sem código, ou com dado pessoal) Enter e submit = 0 POST', () => {
    build();
    fireEvent.submit(form()); // sem código
    enter(screen.getByLabelText('Código da turma'));
    code();
    type(content('Equipe'), 'joao@espm.br');
    fireEvent.submit(form());
    enter(screen.getByLabelText('Código da turma'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('Enter duas vezes seguidas = 1 POST', async () => {
    let drop: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { drop = ok; }));
    build();
    code();
    act(() => { fireEvent.submit(form()); fireEvent.submit(form()); });
    enter(screen.getByLabelText('Código da turma'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => { drop(json(SUCCESS)); });
    await screen.findByText(/Pronto!/);
    fireEvent.submit(form()); // já enviado e nada mudou: não gasta outra cota
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('o botão de enviar é o submit do formulário e continua sendo o único principal', () => {
    build();
    expect(submit().type).toBe('submit');
    expect(document.querySelectorAll('.botao-principal')).toHaveLength(1);
  });
});

describe('(9a) campos novos não nascem empilhados (B3)', () => {
  it('6 campos novos: 10 campos, y todos distintos e a 6 pontos ou mais um do outro; nada novo em 85', async () => {
    build();
    code();
    const more = () => screen.getByRole('button', { name: '+ Adicionar informação' });
    for (let i = 0; i < 6; i++) fireEvent.click(more());
    fireEvent.click(submit());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const fields = bodyOfPost().campos;
    expect(fields).toHaveLength(10);
    const ys = fields.map((c) => c.y).sort((a, b) => a - b);
    expect(new Set(ys).size).toBe(10);
    for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(6);
    expect(fields.filter((c) => c.id.startsWith('campo-')).map((c) => c.y)).not.toContain(85);
    expect(fields.filter((c) => c.id.startsWith('campo-')).slice(0, 2).map((c) => c.y)).toEqual([90, 10]); // 1º e 2º novos
    expect(validateRequest(bodyOfPost()).ok).toBe(true);
  });
});

describe('(9b) erros do servidor na tela: texto exato, detalhe hostil nunca aparece', () => {
  const HOSTILE = 'fale com o professor, CID inválido';
  const ONLY_SCREEN: [string, string, string][] = [
    ['codigo-invalido', 'O código da turma não confere.', 'Confira o código da turma com a equipe e digite de novo.'],
    ['envio-encerrado', 'O prazo de envio acabou.', 'Fale com a equipe.'],
    ['arte-invalida', 'O servidor não aceitou a imagem.', 'Escolha a imagem de novo; se repetir, exporte como JPG.'],
    ['arte-grande', 'A imagem é pesada.', 'Escolha uma menor.'],
    ['pinata-falhou', 'O serviço que guarda os arquivos falhou.', 'Espere um minuto e clique de novo.'],
    ['limite-atingido', 'O limite de envios desta turma acabou.', 'Avise a equipe; não adianta tentar de novo.'],
  ];
  it.each(ONLY_SCREEN)('%s: texto e passo exatos; o detalhe do servidor não aparece', async (error, text, step) => {
    fetchMock.mockImplementation(async () => json({ ok: false, erro: error, detalhe: HOSTILE }, 400));
    build();
    code();
    fireEvent.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(text);
    expect(alert.textContent).toContain(step);
    expect(document.body.textContent).not.toContain('fale com o professor');
    expect(document.body.textContent).not.toContain('CID inválido');
  });

  it.each([
    ['dado-pessoal', 'Parece um CPF no campo.', 'Tire o dado pessoal e tente de novo.'],
    ['campos-invalidos', 'O valor do campo está longo demais.', 'Corrija o campo marcado e tente de novo.'],
  ])('%s: mostra o detalhe do servidor, o passo exato e destaca o campo', async (error, detail, step) => {
    fetchMock.mockImplementation(async () => json({ ok: false, erro: error, detalhe: detail, campoId: 'emissor' }, 400));
    build();
    code();
    fireEvent.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(detail);
    expect(alert.textContent).toContain(step);
    expect(content('Emissor').getAttribute('aria-invalid')).toBe('true');
    expect(within(group('Emissor')).getByText(detail)).toBeTruthy();
    expect(content('Título').getAttribute('aria-invalid')).toBeNull();
  });
});

describe('V2 redesign 3/4: informações fechadas, abertura automática no erro, "Ir ao campo"', () => {
  const rowOf = (label: string) => screen.getByRole('button', { name: `Editar: ${label}` }).closest('li') as HTMLElement;
  const goTo = () => screen.getByRole('button', { name: 'Ir ao campo' });
  const withIssuer = (valor: string) => save({ campos: fieldsDefault().map((c) => (c.id === 'emissor' ? { ...c, valor } : c)) });
  let scrolled: ReturnType<typeof vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>>;
  beforeEach(() => { scrolled = vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>(); Element.prototype.scrollIntoView = scrolled; });
  afterEach(() => { delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView; });

  it('(a) informação fechada com dado pessoal abre sozinha, mostra o erro e continua aberta depois de corrigida', () => {
    withIssuer('joao@espm.br');
    build();
    const open = screen.getByRole('group', { name: 'Informação: Emissor' }); // ninguém clicou em Editar
    expect(within(open).getByText(/Parece um e-mail/)).toBeTruthy();
    expect(within(open).getByLabelText('O que aparece no certificado').getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Editar: Emissor' })).toBeNull();
    type(within(open).getByLabelText('O que aparece no certificado'), 'ESPM');
    expect(screen.getByRole('group', { name: 'Informação: Emissor' })).toBeTruthy(); // corrigiu: segue aberta
    expect(within(open).queryByText(/Parece um e-mail/)).toBeNull();
  });

  it('(a2) título vazio (erro de validação) também abre a informação sozinha', () => {
    save({ campos: fieldsDefault().map((c) => (c.id === 'titulo' ? { ...c, valor: '' } : c)) });
    build();
    expect(screen.getByRole('group', { name: 'Informação: Título' })).toBeTruthy();
    expect(content('Título').getAttribute('aria-invalid')).toBe('true');
  });

  it('(b) sem erro, as quatro informações nascem fechadas (nome e valor numa linha) e as outras seguem fechadas quando uma abre', () => {
    build();
    expect(screen.queryAllByRole('group').filter((g) => g.className.includes('criar-campo'))).toHaveLength(0);
    expect(screen.queryByLabelText('Nome do campo')).toBeNull();
    expect(rowOf('Emissor').textContent).toMatch(/^Emissor: ESPM/);
    expect(rowOf('Equipe').textContent).toMatch(/^Equipe: \(vazio\)/);
    withIssuer('joao@espm.br');
    cleanup();
    build();
    for (const r of ['Título', 'Data', 'Equipe']) expect(screen.getByRole('button', { name: `Editar: ${r}` })).toBeTruthy(); // só a do erro abriu
    expect(screen.getAllByRole('group').filter((g) => g.className.includes('criar-campo'))).toHaveLength(1);
  });

  it('(b2) Editar abre aquela informação, e só ela', () => {
    build();
    fireEvent.click(screen.getByRole('button', { name: 'Editar: Data' }));
    expect(screen.getByRole('group', { name: 'Informação: Data' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar: Emissor' })).toBeTruthy();
  });

  it('(c) "Marque a caixa": Ir ao campo rola e leva o foco à caixa da arte', async () => {
    redrawMock.mockResolvedValue(ARTWORK_OK);
    build();
    code();
    await chooseArtwork();
    expect(reasonOfButton()).toMatch(/Marque a caixa/);
    expect(document.activeElement).not.toBe(checkbox());
    fireEvent.click(goTo());
    expect(document.activeElement).toBe(checkbox());
    expect(scrolled.mock.contexts[0]).toBe(checkbox());
    expect(submit().disabled).toBe(true); // Ir ao campo não destrava o envio
  });

  it('Ir ao campo também leva ao campo com erro, ao arquivo da arte e ao código da turma', () => {
    withIssuer('joao@espm.br');
    build();
    expect(reasonOfButton()).toMatch(/Parece um e-mail/);
    fireEvent.click(goTo());
    expect(document.activeElement).toBe(within(group('Emissor')).getByLabelText('Nome do campo')); // o código marca o nome e o valor; vai ao primeiro
    type(content('Emissor'), 'ESPM');
    expect(reasonOfButton()).toBe('Digite o código da turma.');
    fireEvent.click(goTo());
    expect(document.activeElement).toBe(screen.getByLabelText('Código da turma'));
    code();
    fireEvent.click(screen.getByLabelText('Usar minha arte (PNG ou JPG)'));
    expect(reasonOfButton()).toBe('Escolha o arquivo da sua arte.');
    fireEvent.click(goTo());
    expect(document.activeElement).toBe(screen.getByLabelText('Escolha a imagem'));
  });

  it('sem campo a que ir (já enviado), não há "Ir ao campo"; sem motivo, não há barra', async () => {
    build();
    code();
    expect(screen.queryByRole('button', { name: 'Ir ao campo' })).toBeNull();
    expect(document.getElementById('criar-motivo')).toBeNull();
    fireEvent.click(submit());
    await screen.findByText(/Pronto!/);
    expect(reasonOfButton()).toMatch(/Já enviado/);
    expect(screen.queryByRole('button', { name: 'Ir ao campo' })).toBeNull();
  });

  it('(d) rótulos aprovados presentes e os antigos ("Nome", "Conteúdo") ausentes', () => {
    build();
    group('Emissor');
    expect(screen.getByLabelText('Nome do campo')).toBeTruthy();
    expect(screen.getByLabelText('O que aparece no certificado')).toBeTruthy();
    expect(screen.queryByLabelText('Nome')).toBeNull();
    expect(screen.queryByLabelText('Conteúdo')).toBeNull();
  });

  it('(e) os blocos da tela não têm numeração própria', () => {
    build();
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(expect.arrayContaining(['Fundo do certificado', 'Informações do certificado', 'Gerar e enviar']));
    expect(titles.filter((t) => /^\d+\s*[.)]/.test(t ?? ''))).toEqual([]);
  });

  it('(f) o botão de enviar continua desabilitado, único e principal, enquanto a barra mostra o motivo', () => {
    build();
    expect(submit().disabled).toBe(true);
    expect(document.querySelectorAll('.botao-principal')).toHaveLength(1);
    expect(document.querySelector('.criar-barra')?.textContent).toContain('Digite o código da turma.');
  });
});
