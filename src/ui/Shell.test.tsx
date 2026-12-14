import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { mockChain } from '../contracts/mock';
import type { Session } from '../contracts/session';
import { clearSession, readSession, save } from '../session/storage';
import { clearWalletChanged } from '../session/wallet';

vi.mock('../chain', async () => ({ chain: (await import('../contracts/mock')).mockChain }));

const A = '0xAAAA000000000000000000000000000000000001';
const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
const CONNECTION = { conta: A, chainId: 11155111, saldoWei: 5n } as const;
const ARTWORK = { cidArte: 'bafyARTE', cidJson: 'bafyJSON', origem: 'gerada', conferida: true } as const;
const TITLE_FIELD = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;

beforeEach(() => { localStorage.clear(); clearSession(); clearWalletChanged(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function build(route: string, s: Partial<Session> = {}) {
  save(s);
  return render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>);
}
const topButton = () => document.querySelector('button.ui-carteira') as HTMLButtonElement;
const panelOpen = () => topButton().getAttribute('aria-expanded') === 'true';
const bar = () => document.querySelector('.ui-passos-celular > summary > span')!.textContent;
const stepsNav = () => within(screen.getByRole('navigation', { name: 'Passos' }));

// ---------- topo e painel da carteira ----------
it('topo: nome do site (link para /), botão "Conectar carteira" sem conexão e a conta abreviada com conexão', () => {
  build('/');
  expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Certificados ESPM' }).getAttribute('href')).toBe('/');
  expect(topButton().textContent).toBe('Conectar carteira');
  cleanup(); clearSession();
  build('/', { conexao: CONNECTION });
  expect(topButton().textContent).toBe('0xAAAA…0001');
  expect(topButton().title).toBe(A);
});

it('o botão do topo abre e fecha o painel, que traz o Conectar existente', () => {
  build('/');
  expect(panelOpen()).toBe(false);
  expect(screen.queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull();
  fireEvent.click(topButton());
  expect(panelOpen()).toBe(true);
  expect(screen.getByRole('heading', { name: 'Conectar a carteira' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Conectar MetaMask' })).toBeTruthy();
  fireEvent.click(topButton());
  expect(panelOpen()).toBe(false);
  expect(screen.queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull();
});

// (a) estado compartilhado de verdade: o cartão da página abre o painel do topo pelo contexto (nada de DOM por fora).
it.each(['/publicar', '/emitir', '/prova'])('(a) %s: o "Conectar carteira" do cartão abre o painel do topo e o Connect aparece', (route) => {
  build(route);
  expect(panelOpen()).toBe(false);
  expect(screen.queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull();
  fireEvent.click(within(screen.getByRole('note', { name: 'Antes, conecte a carteira' })).getByRole('button', { name: 'Conectar carteira' }));
  expect(panelOpen()).toBe(true);
  expect(screen.getByRole('heading', { name: 'Conectar a carteira' })).toBeTruthy();
  expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Conectar MetaMask' })).toBeTruthy(); // o Connect está dentro do topo
});

// (b) P1-4: a pergunta "É nossa, manter / Não é, descartar a arte" mora no painel do topo, abre o painel sozinha e o segura aberto até ser respondida.
function wrongWalletArtwork() {
  vi.spyOn(mockChain, 'checarContrato').mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  save({ contrato: CONTRACT, arte: ARTWORK, campos: [TITLE_FIELD] });
}
const QUESTION = 'A arte guardada (Equipe A) pode ser de outra equipe. É da sua?';

it('(b) P1-4: a pergunta sobre a arte aparece no painel do topo, que a segura aberto (não fecha) até responder; "É nossa, manter" mantém a arte', async () => {
  wrongWalletArtwork();
  build('/');
  fireEvent.click(topButton());
  fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
  expect(await screen.findByText(QUESTION)).toBeTruthy();
  expect(within(screen.getByRole('banner')).getByText(QUESTION)).toBeTruthy();
  expect(topButton().disabled).toBe(true); // pendente: não dá para esconder a pergunta
  fireEvent.click(topButton());
  expect(panelOpen()).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'É nossa, manter' }));
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect(readSession().arte).toBeTruthy();
  expect(topButton().disabled).toBe(false);
  fireEvent.click(topButton());
  expect(panelOpen()).toBe(false);
});

it('(b) P1-4: "Não é, descartar a arte" apaga a arte da Sessão e libera o painel', async () => {
  wrongWalletArtwork();
  build('/');
  fireEvent.click(topButton());
  fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
  await screen.findByText(QUESTION);
  fireEvent.click(screen.getByRole('button', { name: 'Não é, descartar a arte' }));
  expect(readSession().arte).toBeUndefined();
  expect(topButton().disabled).toBe(false);
});

it('(b) P1-4: se o aluno fechou o painel enquanto conectava, a pergunta o reabre sozinha', async () => {
  wrongWalletArtwork();
  let resolve!: (c: typeof CONNECTION) => void;
  vi.spyOn(mockChain, 'conectar').mockReturnValue(new Promise((r) => { resolve = r; }));
  build('/');
  fireEvent.click(topButton());
  fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
  fireEvent.click(topButton()); // fecha enquanto a MetaMask pensa
  expect(panelOpen()).toBe(false);
  await act(async () => { resolve(CONNECTION); });
  expect(await screen.findByText(QUESTION)).toBeTruthy();
  expect(panelOpen()).toBe(true);
});

it('aviso do Connect (erro de conexão) também abre o painel fechado', async () => {
  vi.spyOn(mockChain, 'conectar').mockRejectedValue(new TypeError('Failed to fetch'));
  build('/');
  fireEvent.click(topButton());
  fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
  fireEvent.click(topButton());
  expect(panelOpen()).toBe(false);
  await waitFor(() => expect(panelOpen()).toBe(true));
  expect(screen.getByRole('alert').textContent).toBe('Não consegui falar com a rede. Tente de novo.');
});

// ---------- faixa fixa ----------
it('faixa "Este site nunca pede sua frase de recuperação": uma só, role="note", "nunca" em <strong>', () => {
  for (const route of ['/', '/criar', '/publicar', '/emitir', '/prova', '/integracao', '/nao-existe']) {
    build(route);
    const phrase = screen.getAllByRole('note').filter((n) => /frase de recuperação/.test(n.textContent ?? ''));
    expect(phrase, route).toHaveLength(1);
    expect(phrase[0].innerHTML).toBe('Este site <strong>nunca</strong> pede sua frase de recuperação.');
    cleanup(); clearSession();
  }
});

// ---------- passos ----------
it('passos no notebook: Criar, Publicar, Entregar, Prova, Site, com as rotas; o atual leva aria-current="step"', () => {
  build('/publicar');
  const links = stepsNav().getAllByRole('link');
  expect(links.map((a) => a.querySelector('.ui-passo-nome')!.textContent)).toEqual(['Criar', 'Publicar', 'Entregar', 'Prova', 'Site']);
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['/criar', '/publicar', '/emitir', '/prova', '/integracao']);
  expect(links.map((a) => a.getAttribute('aria-current'))).toEqual([null, 'step', null, null, null]);
});

it.each([['/criar', 0], ['/publicar', 1], ['/emitir', 2], ['/prova', 3], ['/integracao', 4], ['/Emitir/', 2]] as const)('%s marca o passo %i como atual', (route, index) => {
  build(route);
  const current = stepsNav().getAllByRole('link').findIndex((a) => a.getAttribute('aria-current') === 'step');
  expect(current).toBe(index);
});

it('no Início e na página "não encontrada" nenhum passo é o atual', () => {
  for (const route of ['/', '/xyz']) {
    build(route);
    expect(stepsNav().getAllByRole('link').some((a) => a.hasAttribute('aria-current'))).toBe(false);
    cleanup();
  }
});

it('estado dos passos: feito (✓ Pronto) e o próximo, no notebook e na lista do celular', () => {
  build('/', { arte: ARTWORK });
  // marca (✓ ou número) + nome curto + rótulo só para leitor de tela (Pronto / Próximo)
  expect(stepsNav().getAllByRole('link').map((a) => a.textContent)).toEqual(['✓Criar Pronto', '2Publicar Próximo', '3Entregar', '4Prova', '5Site']);
  const mobile = within(document.querySelector('.ui-passos-celular') as HTMLElement);
  expect(mobile.getByText('✓ Pronto')).toBeTruthy();
  expect(mobile.getByText('▶ Próximo')).toBeTruthy();
});

// (i) celular: "Passo N de 5 · título"
it.each([
  ['/ (sessão vazia)', 'Passo 1 de 5 · Criar o certificado', {}],
  ['/ (com arte)', 'Passo 2 de 5 · Publicar o contrato', { arte: ARTWORK }],
  // com arte e contrato o "Site" já está pronto (só pede o contrato): N é o passo da vez, não a contagem de prontos + 1 (seria "Passo 4 · Entregar")
  ['/ (arte e contrato)', 'Passo 3 de 5 · Entregar aos membros', { arte: ARTWORK, contrato: CONTRACT }],
  ['/ (tudo pronto)', 'Passo 5 de 5 · Mostrar no seu site', { conexao: CONNECTION, arte: ARTWORK, contrato: CONTRACT, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] }],
  ['/criar', 'Passo 1 de 5 · Criar o certificado', {}],
  ['/publicar', 'Passo 2 de 5 · Publicar o contrato', {}],
  ['/emitir', 'Passo 3 de 5 · Entregar aos membros', {}],
  ['/prova', 'Passo 4 de 5 · Prova e kit', {}],
  ['/integracao', 'Passo 5 de 5 · Mostrar no seu site', {}],
] as [string, string, Partial<Session>][])('(i) barra do celular em %s: "%s"', (where, text, s) => {
  const route = where.split(' ')[0];
  build(route, s);
  expect(bar()).toBe(text);
});

it('lista do celular: abre a lista dos 5 passos (details fechado), com o passo atual marcado', () => {
  build('/prova');
  const details = document.querySelector('.ui-passos-celular') as HTMLDetailsElement;
  expect(details.open).toBe(false);
  const links = within(details).getAllByRole('link');
  expect(links.map((a) => a.textContent)).toEqual([
    expect.stringContaining('Criar o certificado'), expect.stringContaining('Publicar o contrato'), expect.stringContaining('Entregar aos membros'),
    expect.stringContaining('Prova e kit'), expect.stringContaining('Mostrar no seu site'),
  ]);
  expect(links.map((a) => a.getAttribute('aria-current'))).toEqual([null, null, null, 'step', null]);
});

it('lista do celular: tocar num passo navega e a lista fecha', () => {
  build('/');
  const details = () => document.querySelector('.ui-passos-celular') as HTMLDetailsElement;
  fireEvent.click(within(details()).getByText(/^Passo 1 de 5/));
  details().open = true; // o jsdom não abre o <details> no clique do <summary>
  fireEvent.click(within(details()).getByRole('link', { name: /Publicar o contrato/ }));
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Publicar o contrato');
  expect(details().open).toBe(false);
});

it('o CSS troca notebook e celular no limite de 640 px', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/shell.css'), 'utf8');
  expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.ui-passos \{ display: none; \}\s*\.ui-passos-celular \{ display: block; \}/);
  expect(css).toMatch(/\.ui-passos-celular \{ display: none;/); // fora do celular a barra não aparece
  expect(css).toMatch(/\.ui-painel\[hidden\] \{ display: none; \}/); // o painel fechado fica fora de tela (continua montado)
});

// ---------- rodapé ----------
it('rodapé: "Sua sessão" dentro de <details> fechado; abrir mostra a sessão; sem coluna lateral nos módulos', () => {
  build('/emitir', { conexao: CONNECTION, contrato: CONTRACT });
  const footer = screen.getByRole('contentinfo');
  const details = footer.querySelector('details') as HTMLDetailsElement;
  expect(details.open).toBe(false);
  expect(within(footer).getByText('Sua sessão', { selector: 'summary' })).toBeTruthy();
  expect(within(footer).getByText('0xAAAA…0001')).toBeTruthy();
  expect(document.querySelector('aside, .ui-lateral, .ui-colunas')).toBeNull();
  fireEvent.click(within(footer).getByText('Sua sessão', { selector: 'summary' }));
  expect(details.open).toBe(true);
});

it('a casca não manda a carteira ser conectada dentro da página: nenhum módulo renderiza o Connect fora do topo', () => {
  for (const route of ['/', '/criar', '/publicar', '/emitir', '/prova', '/integracao']) {
    build(route);
    const main = document.querySelector('main') as HTMLElement;
    expect(main.querySelector('.ui-painel'), route).toBeNull();
    expect(within(main).queryByRole('heading', { name: 'Conectar a carteira' }), route).toBeNull();
    expect(document.querySelectorAll('h2').length > 0 && screen.getAllByRole('heading', { name: 'Conectar a carteira', hidden: true })).toHaveLength(1); // um Connect só, no topo
    cleanup();
  }
});
