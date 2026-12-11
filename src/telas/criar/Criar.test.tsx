import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIMITES, lerArte, validarPedido } from '../../certificado';
import { JPEG_1X1 } from '../../certificado/fixtures';
import type { Campo, PedidoIpfs } from '../../contracts/certificado';
import { gravar, lerSessao, limparSessao } from '../../sessao/armazenamento';
import { Criar } from './Criar';
import { redesenhar } from './redesenhar';

vi.mock('./redesenhar', async (original) => {
  const real = await original<typeof import('./redesenhar')>();
  return { ...real, redesenhar: vi.fn(real.redesenhar) };
});

const redesenharMock = vi.mocked(redesenhar);
const BOTAO = 'Gerar e enviar ao IPFS';
const ARTE_OK = { ok: true, base64: JPEG_1X1 } as const;
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const SUCESSO = { ok: true, cidArte: 'bafyarte111', cidJson: 'bafyjson222' };
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  localStorage.clear();
  limparSessao();
  redesenharMock.mockImplementation((await vi.importActual<typeof import('./redesenhar')>('./redesenhar')).redesenhar);
  fetchMock = vi.fn(async () => json(SUCESSO));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const montar = () => render(<MemoryRouter><Criar /></MemoryRouter>);
const enviar = () => screen.getByRole('button', { name: BOTAO }) as HTMLButtonElement;
const grupo = (rotulo: string) => screen.getByRole('group', { name: `Informação: ${rotulo}` });
const digitar = (el: HTMLElement, valor: string) => fireEvent.change(el, { target: { value: valor } });
const codigo = (valor = 'turma-123') => digitar(screen.getByLabelText('Código da turma'), valor);
const conteudo = (rotulo: string) => within(grupo(rotulo)).getByLabelText('Conteúdo') as HTMLInputElement;
const caixa = () => screen.getByLabelText('Minha arte não tem nome, RA nem foto de pessoa') as HTMLInputElement;
const aguardarPreparo = () => waitFor(() => expect(screen.queryByText('Preparando a imagem…')).toBeNull());
const motivoDoBotao = () => document.getElementById(enviar().getAttribute('aria-describedby') ?? '')?.textContent ?? null;
const corpoDoPost = () => JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as PedidoIpfs;
const svgDaPrevia = () => decodeURIComponent((screen.getByAltText('Prévia do certificado') as HTMLImageElement).src.split(',').slice(1).join(','));

async function escolherArte(tipo = 'image/png', nome = 'a.png', conteudoArquivo = 'x') {
  if (!screen.queryByLabelText('Escolha a imagem')) fireEvent.click(screen.getByLabelText('Usar minha arte (PNG ou JPG)'));
  fireEvent.change(screen.getByLabelText('Escolha a imagem'), { target: { files: [new File([conteudoArquivo], nome, { type: tipo })] } });
  await aguardarPreparo();
}

describe('moldura e padrão', () => {
  it('mostra o módulo com os 4 campos padrão, "Transferível: não" fixo e o texto padrão da descrição', () => {
    montar();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Criar o certificado');
    for (const r of ['Título', 'Emissor', 'Data', 'Equipe']) expect(grupo(r)).toBeTruthy();
    expect(conteudo('Título').value).toBe('Certificado de participação');
    expect(conteudo('Emissor').value).toBe('ESPM');
    expect(conteudo('Data').value).toMatch(/^[a-zç]+ de \d{4}$/);
    expect(screen.getByText(/Transferível: não/).closest('li')?.querySelector('input')).toBeNull();
    expect((screen.getByLabelText('Descrição') as HTMLTextAreaElement).value).toBe('Certificado de participação emitido pela ESPM. Este certificado não pode ser transferido.');
    expect(screen.getByText('A letra pode variar um pouco na MetaMask e no Etherscan; a posição não muda.')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/metadado|\bCID\b/i);
  });

  it('com campos na Sessão, começa por eles em vez do padrão', () => {
    const c: Campo = { id: 'titulo', rotulo: 'Título', valor: 'Da sessão', naImagem: true, x: 10, y: 20, tamanho: 'M', cor: 'escura' };
    gravar({ campos: [c] });
    montar();
    expect(conteudo('Título').value).toBe('Da sessão');
    expect(screen.queryByRole('group', { name: 'Informação: Emissor' })).toBeNull();
  });
});

describe('(a) trocar a arte desmarca a caixa (T09-07)', () => {
  it('nova escolha de arquivo desmarca a caixa e desabilita o botão', async () => {
    redesenharMock.mockResolvedValue(ARTE_OK);
    montar();
    codigo();
    await escolherArte();
    expect(enviar().disabled).toBe(true); // arte sem caixa marcada
    fireEvent.click(caixa());
    expect(caixa().checked).toBe(true);
    expect(enviar().disabled).toBe(false);
    await escolherArte('image/jpeg', 'b.jpg');
    expect(caixa().checked).toBe(false);
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toMatch(/Marque a caixa/);
  });

  it('voltar ao modelo e escolher outra arte também desmarca', async () => {
    redesenharMock.mockResolvedValue(ARTE_OK);
    montar();
    codigo();
    await escolherArte();
    fireEvent.click(caixa());
    fireEvent.click(screen.getByLabelText('Usar o modelo pronto do site'));
    expect(screen.queryByLabelText('Minha arte não tem nome, RA nem foto de pessoa')).toBeNull();
    await escolherArte();
    expect(caixa().checked).toBe(false);
    expect(enviar().disabled).toBe(true);
  });

  it('a caixa só existe com arte própria', () => {
    montar();
    expect(screen.queryByLabelText('Minha arte não tem nome, RA nem foto de pessoa')).toBeNull();
  });
});

describe('(b) dado pessoal na hora (T09-20)', () => {
  it('desabilita o botão, mostra o motivo junto dele, destaca o campo; sem dado pessoal reabilita', () => {
    montar();
    codigo();
    expect(enviar().disabled).toBe(false);
    digitar(conteudo('Equipe'), 'joao@espm.br');
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toMatch(/Parece um e-mail/);
    expect(screen.getAllByText(/Parece um e-mail/).length).toBeGreaterThanOrEqual(2); // aviso + junto do botão
    expect(screen.getByRole('alert').textContent).toMatch(/Parece um e-mail/);
    expect(conteudo('Equipe').getAttribute('aria-invalid')).toBe('true');
    expect(conteudo('Emissor').getAttribute('aria-invalid')).toBeNull();
    digitar(conteudo('Equipe'), 'Time Azul');
    expect(enviar().disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(conteudo('Equipe').getAttribute('aria-invalid')).toBeNull();
  });

  it('rótulo barrado e dado pessoal na descrição também travam', () => {
    montar();
    codigo();
    digitar(within(grupo('Equipe')).getByLabelText('Nome'), 'Nome do aluno');
    expect(enviar().disabled).toBe(true);
    digitar(within(grupo('Nome do aluno')).getByLabelText('Nome'), 'Equipe');
    expect(enviar().disabled).toBe(false);
    digitar(screen.getByLabelText('Descrição'), 'CPF 123.456.789-09');
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toMatch(/CPF/);
  });
});

describe('motivos do botão (um por vez)', () => {
  it('falta o código da turma', () => {
    montar();
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toBe('Digite o código da turma.');
    codigo('   '); // só espaços não vale
    expect(enviar().disabled).toBe(true);
    codigo();
    expect(enviar().disabled).toBe(false);
    expect(enviar().getAttribute('aria-describedby')).toBeNull();
  });

  it('arte própria sem arquivo escolhido', () => {
    montar();
    codigo();
    fireEvent.click(screen.getByLabelText('Usar minha arte (PNG ou JPG)'));
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toBe('Escolha o arquivo da sua arte.');
  });

  it('só um botão principal na tela', () => {
    montar();
    expect(document.querySelectorAll('.botao-principal').length).toBe(1);
  });
});

describe('(c) montarSvg lançando não quebra a tela', () => {
  it('arte inválida: aviso na prévia, botão desabilitado, sem exceção', async () => {
    redesenharMock.mockResolvedValue({ ok: true, base64: 'AAAA' }); // base64 válido, mas não é PNG/JPEG: montarSvg lança
    montar();
    codigo();
    await escolherArte();
    fireEvent.click(caixa());
    expect(screen.getByRole('alert').textContent).toMatch(/não é um PNG ou JPG válido/);
    expect(screen.getByRole('alert').textContent).toMatch(/escolha a imagem de novo/i);
    expect(screen.queryByAltText('Prévia do certificado')).toBeNull();
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toMatch(/Escolha a imagem de novo/);
    redesenharMock.mockResolvedValue(ARTE_OK);
    await escolherArte('image/jpeg', 'b.jpg');
    expect(screen.queryByAltText('Prévia do certificado')).not.toBeNull();
  });
});

describe('(d) cor clara sobre o modelo', () => {
  const clara = (rotulo: string) => fireEvent.change(within(grupo(rotulo)).getByLabelText('Cor'), { target: { value: 'clara' } });
  it('avisa (sem travar) com o modelo; com arte própria o aviso some', async () => {
    redesenharMock.mockResolvedValue(ARTE_OK);
    montar();
    codigo();
    expect(screen.queryByText(/está em cor clara/)).toBeNull();
    clara('Emissor');
    expect(screen.getByText(/O texto “Emissor” está em cor clara e some no fundo claro do modelo\. Troque para a cor escura ou use uma arte escura\./)).toBeTruthy();
    expect(grupo('Emissor').className).toContain('criar-campo-atencao');
    expect(enviar().disabled).toBe(false); // avisa, não trava
    await escolherArte();
    expect(screen.queryByText(/está em cor clara/)).toBeNull();
  });

  it('campo fora da imagem não avisa', () => {
    montar();
    clara('Emissor');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar na imagem: Emissor' }));
    expect(screen.queryByText(/está em cor clara/)).toBeNull();
  });
});

describe('envio', () => {
  it('(e)(m) código da turma com espaços vai aparado; o corpo passa em validarPedido', async () => {
    montar();
    codigo('  abc  ');
    fireEvent.click(enviar());
    await screen.findByText(/Pronto!/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/ipfs');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const corpo = corpoDoPost();
    expect(corpo.codigoTurma).toBe('abc');
    expect(corpo.nome).toBe('Certificado de participação');
    expect(corpo.fundo).toEqual({ tipo: 'modelo' });
    expect(corpo.campos).toHaveLength(4);
    expect(validarPedido(corpo).ok).toBe(true);
  });

  it('(f) arte própria: base64 sem "data:", passa em lerArte, é o que o canvas desenhou (não o original) e o canvas é 1600×1131', async () => {
    const tamanhos: [number, number][] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
      tamanhos.push([this.width, this.height]);
      return `data:image/jpeg;base64,${JPEG_1X1}`;
    });
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3000, height: 2000, close: vi.fn() })));
    montar();
    codigo();
    await escolherArte('image/jpeg', 'foto.jpg', 'EXIF-GPS-LOCALIZACAO-SECRETA');
    fireEvent.click(caixa());
    fireEvent.click(enviar());
    await screen.findByText(/Pronto!/);
    const corpo = corpoDoPost();
    expect(corpo.fundo.tipo).toBe('arte');
    const b64 = corpo.fundo.tipo === 'arte' ? corpo.fundo.base64 : '';
    expect(b64.startsWith('data:')).toBe(false);
    expect(lerArte(b64).ok).toBe(true);
    expect(b64).toBe(JPEG_1X1);
    expect(atob(b64)).not.toContain('EXIF-GPS');
    expect(JSON.stringify(corpo)).not.toContain('EXIF-GPS');
    expect(tamanhos).toEqual([[1600, 1131]]);
    expect(validarPedido(corpo).ok).toBe(true);
  });

  it.each([['image/heic', 'foto.heic'], ['image/gif', 'a.gif'], ['image/webp', 'a.webp'], ['application/pdf', 'a.pdf']])(
    '(f) %s é recusado com a mensagem do formato e nada é enviado', async (tipo, nome) => {
      montar();
      codigo();
      await escolherArte(tipo, nome);
      expect(screen.getByText('Esse formato não funciona. Exporte a imagem como JPG ou PNG e escolha de novo.')).toBeTruthy();
      expect(enviar().disabled).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
    });

  it('(f) imagem pesada demais: erro com próximo passo', async () => {
    redesenharMock.mockResolvedValue({ ok: false, erro: 'pesada' });
    montar();
    await escolherArte();
    expect(screen.getByText('A imagem é pesada demais. Escolha uma menor.')).toBeTruthy();
  });

  it('(g) resposta que não é JSON, corpo vazio, rede caindo e tempo viram mensagem tratada; a tela segue de pé', async () => {
    const casos: [string, () => Promise<Response>][] = [
      ['HTML 500', async () => new Response('<html>Internal Server Error</html>', { status: 500 })],
      ['vazio', async () => new Response('', { status: 502 })],
      ['JSON sem ok', async () => json({ qualquer: 1 })],
      ['sem rede', async () => { throw new TypeError('Failed to fetch'); }],
      ['tempo', async () => { throw new DOMException('aborted', 'AbortError'); }],
    ];
    montar();
    codigo();
    for (const [, resposta] of casos) {
      fetchMock.mockImplementationOnce(resposta);
      fireEvent.click(enviar());
      const alerta = await screen.findByText('Não consegui falar com o servidor de envio.');
      expect(alerta.closest('[role="alert"]')?.textContent).toContain('Confira a internet e tente de novo; se repetir, avise a equipe.');
      expect(document.body.textContent).not.toMatch(/Internal Server Error|Algo deu errado/);
      expect(enviar().disabled).toBe(false); // pode tentar de novo
      cleanup();
      montar();
      codigo();
    }
    expect(fetchMock).toHaveBeenCalledTimes(casos.length);
  });

  const MAPA: [string, string, string][] = [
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
  it.each(MAPA)('(h) %s → mensagem com próximo passo, campo destacado e nenhum código mostrado', async (erro, passo, texto) => {
    fetchMock.mockImplementation(async () => json({ ok: false, erro, detalhe: texto, campoId: 'emissor' }, 400));
    montar();
    codigo();
    fireEvent.click(enviar());
    const alerta = await screen.findByRole('alert');
    expect(alerta.textContent).toContain(texto);
    expect(alerta.textContent).toContain(passo);
    expect(alerta.textContent).not.toMatch(/\bCID\b/);
    expect(screen.queryByText('Código da arte')).toBeNull(); // limite: o servidor não devolve código quando falha
    if (erro === 'dado-pessoal' || erro === 'campos-invalidos') {
      expect(conteudo('Emissor').getAttribute('aria-invalid')).toBe('true');
    }
    expect(enviar().disabled).toBe(false);
  });

  it('(i) sucesso: grava arte (gerada, não conferida) e campos na Sessão; mostra os 2 códigos com Copiar e o link para /publicar', async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escrever }, configurable: true });
    montar();
    digitar(conteudo('Emissor'), 'Finance ESPM');
    codigo();
    fireEvent.click(enviar());
    await screen.findByText('Pronto! Guarde estes códigos: não precisa enviar de novo.');
    const s = lerSessao();
    expect(s.arte).toEqual({ cidArte: 'bafyarte111', cidJson: 'bafyjson222', origem: 'gerada', conferida: false });
    expect(s.campos).toEqual(corpoDoPost().campos);
    expect(s.campos?.find((c) => c.id === 'emissor')?.valor).toBe('Finance ESPM');
    expect(localStorage.getItem('espm.sessao.v1')).not.toContain('turma-123'); // o código da turma nunca é guardado
    expect(screen.getByText('Código da arte')).toBeTruthy();
    expect(screen.getByText('Código do certificado')).toBeTruthy();
    expect(screen.getByText('bafyarte111')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código da arte' }));
    await waitFor(() => expect(escrever).toHaveBeenCalledWith('bafyarte111'));
    await screen.findByText('Copiado');
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código do certificado' }));
    await waitFor(() => expect(escrever).toHaveBeenCalledWith('bafyjson222'));
    const link = screen.getByRole('link', { name: 'Próximo: publicar o contrato' });
    expect(link.getAttribute('href')).toBe('/publicar');
    expect(link.className).not.toContain('botao-principal');
    expect(enviar().disabled).toBe(true); // não gasta cota de novo
    expect(motivoDoBotao()).toMatch(/Já enviado/);
  });

  it('(i) copiar que falha: avisa "Copie à mão"', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('negado')) }, configurable: true });
    montar();
    codigo();
    fireEvent.click(enviar());
    await screen.findByText(/Pronto!/);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar código da arte' }));
    await screen.findByText(/Copie à mão/);
  });

  it('(i) depois do sucesso, mudar algo faz o resultado sumir e reabilita o botão (a Sessão só troca em novo sucesso)', async () => {
    montar();
    codigo();
    fireEvent.click(enviar());
    await screen.findByText(/Pronto!/);
    digitar(conteudo('Equipe'), 'Time Azul');
    expect(screen.queryByText(/Pronto!/)).toBeNull();
    expect(screen.queryByText('Código da arte')).toBeNull();
    expect(enviar().disabled).toBe(false);
    expect(lerSessao().arte?.cidArte).toBe('bafyarte111');
  });

  it('(i) erro não grava nada na Sessão', async () => {
    fetchMock.mockImplementation(async () => json({ ok: false, erro: 'pinata-falhou', detalhe: '' }, 502));
    montar();
    codigo();
    fireEvent.click(enviar());
    await screen.findByRole('alert');
    expect(lerSessao().arte).toBeUndefined();
    expect(lerSessao().campos).toBeUndefined();
  });

  it('(j) duplo clique no mesmo instante = 1 POST', async () => {
    let soltar: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((ok) => { soltar = ok; }));
    montar();
    codigo();
    const b = enviar();
    act(() => { b.click(); b.click(); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toBe('Enviando… aguarde.');
    await act(async () => { soltar(json(SUCESSO)); });
    await screen.findByText(/Pronto!/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('(k) arrastar e setas', () => {
  const alca = (rotulo: string) => screen.getByRole('button', { name: `Mover: ${rotulo}` });
  const posicao = (rotulo: string) => { const e = alca(rotulo); return [e.style.left, e.style.top]; };
  function simularCaixa() {
    const caixaPrevia = document.querySelector('.criar-previa-caixa') as HTMLElement;
    vi.spyOn(caixaPrevia, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, width: 400, height: 200, right: 500, bottom: 250, x: 100, y: 50, toJSON: () => ({}) });
  }

  it('o ponteiro vira % do retângulo da prévia, limitado a 0-100 e com 1 casa; solto, não segue', () => {
    montar();
    simularCaixa();
    const a = alca('Emissor');
    fireEvent.pointerDown(a, { pointerId: 1, clientX: 300, clientY: 100 });
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 300, clientY: 100 });
    expect(posicao('Emissor')).toEqual(['50%', '25%']);
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 233, clientY: 77 }); // (233-100)/400 = 33,25 → 33,3 ; (77-50)/200 = 13,5
    expect(posicao('Emissor')).toEqual(['33.3%', '13.5%']);
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 9999, clientY: -500 });
    expect(posicao('Emissor')).toEqual(['100%', '0%']);
    fireEvent.pointerMove(a, { pointerId: 1, clientX: -9999, clientY: 9999 });
    expect(posicao('Emissor')).toEqual(['0%', '100%']);
    fireEvent.pointerUp(a, { pointerId: 1 });
    fireEvent.pointerMove(a, { pointerId: 1, clientX: 300, clientY: 100 });
    expect(posicao('Emissor')).toEqual(['0%', '100%']);
    expect(posicao('Título')).toEqual(['50%', '28%']); // os outros não se mexem
  });

  it('mover sem apertar antes não faz nada', () => {
    montar();
    simularCaixa();
    fireEvent.pointerMove(alca('Emissor'), { pointerId: 1, clientX: 300, clientY: 100 });
    expect(posicao('Emissor')).toEqual(['50%', '42%']);
  });

  it('setas movem 1%, Shift move 5%, nunca sai de 0-100; a alça seleciona o campo na lista', () => {
    montar();
    const a = alca('Emissor');
    fireEvent.focus(a);
    expect(grupo('Emissor').className).toContain('criar-campo-ativo');
    expect(grupo('Título').className).not.toContain('criar-campo-ativo');
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(posicao('Emissor')).toEqual(['51%', '42%']);
    fireEvent.keyDown(a, { key: 'ArrowLeft', shiftKey: true });
    fireEvent.keyDown(a, { key: 'ArrowLeft', shiftKey: true });
    expect(posicao('Emissor')).toEqual(['41%', '42%']);
    fireEvent.keyDown(a, { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(a, { key: 'ArrowUp' });
    expect(posicao('Emissor')).toEqual(['41%', '46%']);
    for (let i = 0; i < 30; i++) fireEvent.keyDown(a, { key: 'ArrowUp', shiftKey: true });
    expect(posicao('Emissor')[1]).toBe('0%');
    for (let i = 0; i < 30; i++) fireEvent.keyDown(a, { key: 'ArrowRight', shiftKey: true });
    expect(posicao('Emissor')[0]).toBe('100%'); // 41 + 150 limitado a 100
  });
});

describe('(l) campos', () => {
  it('apagar: some o campo; o Título não pode ser apagado', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar: Equipe' }));
    expect(screen.queryByRole('group', { name: 'Informação: Equipe' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Apagar: Título' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/O título é obrigatório/)).toBeTruthy();
    for (const r of ['Emissor', 'Data']) fireEvent.click(screen.getByRole('button', { name: `Apagar: ${r}` }));
    expect(screen.getAllByRole('group').filter((g) => g.className.includes('criar-campo'))).toHaveLength(1); // sobra só o Título
  });

  it('adicionar vai até 10; no 10º o botão desabilita com o motivo; ids estáveis e únicos (a-z0-9-)', () => {
    montar();
    codigo();
    const mais = () => screen.getByRole('button', { name: '+ Adicionar informação' }) as HTMLButtonElement;
    for (let i = 0; i < 6; i++) fireEvent.click(mais());
    expect(mais().disabled).toBe(true);
    expect(screen.getByText(/limite de 10 informações/)).toBeTruthy();
    expect(mais().getAttribute('aria-describedby')).toBe('criar-limite');
    fireEvent.click(screen.getByRole('button', { name: 'Apagar: Informação 3' }));
    expect(mais().disabled).toBe(false);
    fireEvent.click(mais());
    fireEvent.click(enviar());
    return waitFor(() => {
      const ids = corpoDoPost().campos.map((c) => c.id);
      expect(ids).toHaveLength(LIMITES.camposMax);
      expect(new Set(ids).size).toBe(10);
      expect(ids.every((id) => /^[a-z0-9-]{1,32}$/.test(id))).toBe(true);
      expect(validarPedido(corpoDoPost()).ok).toBe(true);
    });
  });

  it('👁 liga/desliga "na imagem": aria-pressed, a alça e o texto da prévia somem; o campo continua no pedido', async () => {
    montar();
    codigo();
    const olho = screen.getByRole('button', { name: 'Mostrar na imagem: Emissor' });
    expect(olho.getAttribute('aria-pressed')).toBe('true');
    expect(svgDaPrevia()).toContain('>ESPM<');
    fireEvent.click(olho);
    expect(olho.getAttribute('aria-pressed')).toBe('false');
    expect(svgDaPrevia()).not.toContain('>ESPM<');
    expect(screen.queryByRole('button', { name: 'Mover: Emissor' })).toBeNull();
    fireEvent.click(enviar());
    await screen.findByText(/Pronto!/);
    const emissor = corpoDoPost().campos.find((c) => c.id === 'emissor');
    expect(emissor).toMatchObject({ valor: 'ESPM', naImagem: false });
  });

  it('tamanho P/M/G e cor clara/escura entram no pedido e na prévia', async () => {
    montar();
    codigo();
    fireEvent.change(within(grupo('Emissor')).getByLabelText('Tamanho'), { target: { value: 'G' } });
    fireEvent.change(within(grupo('Data')).getByLabelText('Cor'), { target: { value: 'clara' } });
    expect(svgDaPrevia().match(/font-size="88"/g)).toHaveLength(2); // Título e Emissor
    fireEvent.click(enviar());
    await screen.findByText(/Pronto!/);
    const c = corpoDoPost().campos;
    expect(c.find((x) => x.id === 'emissor')?.tamanho).toBe('G');
    expect(c.find((x) => x.id === 'data')?.cor).toBe('clara');
  });

  it('Título é obrigatório: vazio trava o botão, mostra o motivo e marca o campo', () => {
    montar();
    codigo();
    digitar(conteudo('Título'), '   ');
    expect(enviar().disabled).toBe(true);
    expect(motivoDoBotao()).toMatch(/título precisa ter de 1 a 80/);
    expect(conteudo('Título').getAttribute('aria-invalid')).toBe('true');
    digitar(conteudo('Título'), 'Meu certificado');
    expect(enviar().disabled).toBe(false);
  });

  it('rótulo "Transferível" (qualquer caixa/acento) é avisado antes e trava o envio', () => {
    montar();
    codigo();
    const nome = within(grupo('Equipe')).getByLabelText('Nome');
    for (const r of ['Transferível', 'TRANSFERIVEL', ' transferivel ']) {
      digitar(nome, r);
      expect(enviar().disabled).toBe(true);
      expect(motivoDoBotao()).toMatch(/“Transferível” é reservado/);
      expect(nome.getAttribute('aria-invalid')).toBe('true');
    }
    digitar(nome, 'Equipe');
    expect(enviar().disabled).toBe(false);
  });

  it('respeita os limites dos campos de texto (nome 40, conteúdo 120, título 80, descrição 300)', () => {
    montar();
    expect(within(grupo('Emissor')).getByLabelText('Nome').getAttribute('maxlength')).toBe('40');
    expect(conteudo('Emissor').getAttribute('maxlength')).toBe('120');
    expect(conteudo('Título').getAttribute('maxlength')).toBe('80');
    expect(screen.getByLabelText('Descrição').getAttribute('maxlength')).toBe('300');
  });
});
