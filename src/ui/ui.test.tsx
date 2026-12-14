import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { save, readSession, clearSession } from '../session/storage';
import { TermHelp } from './TermHelp';
import { Notice } from './Notice';
import { Button } from './Button';
import { Field } from './Field';
import { Card } from './Card';
import { Module } from './Module';
import { Blocker } from './Blocker';
import { SessionPanel } from './SessionPanel';

vi.mock('../chain', async () => ({ chain: (await import('../contracts/mock')).mockChain }));

const ACCOUNT = '0xAAAA000000000000000000000000000000000001';
const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
beforeEach(() => { localStorage.clear(); clearSession(); });
afterEach(cleanup);

it('Botao: secundário e type="button" por padrão; principal muda a classe; repassa props', () => {
  const clique = vi.fn();
  render(<><Button onClick={clique}>a</Button><Button variant="principal" disabled>b</Button><Button type="submit">c</Button></>);
  const [a, b, c] = screen.getAllByRole('button') as HTMLButtonElement[];
  expect(a.type).toBe('button');
  expect(a.className).not.toContain('botao-principal');
  expect(b.className).toContain('botao-principal');
  expect(b.disabled).toBe(true);
  expect(c.type).toBe('submit');
  fireEvent.click(a);
  expect(clique).toHaveBeenCalledTimes(1);
});

it('Card: título como cabeçalho e região nomeada', () => {
  render(<Card titulo="Meu card"><p>dentro</p></Card>);
  expect(screen.getByRole('region', { name: 'Meu card' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Meu card' })).toBeTruthy();
  expect(screen.getByText('dentro')).toBeTruthy();
});

it('Blocker: note nomeado pelo título, com o texto e a ação', () => {
  render(<Blocker title="Antes, faça isto" text="Porque sim." action={<Button>Fazer</Button>} />);
  const note = screen.getByRole('note', { name: 'Antes, faça isto' });
  expect(note.textContent).toBe('Antes, faça isto' + 'Porque sim.' + 'Fazer');
  expect(within(note).getByRole('button', { name: 'Fazer' })).toBeTruthy();
});

it('Campo: rótulo ligado, ajuda e erro descrevem o campo, erro marca aria-invalid', () => {
  const { rerender } = render(<Field label="Nome" help="Cole aqui." />);
  const field = screen.getByLabelText('Nome');
  expect(field.getAttribute('aria-invalid')).toBeNull();
  expect(field.getAttribute('aria-describedby')).toBe(screen.getByText('Cole aqui.').id);
  rerender(<Field label="Nome" help="Cole aqui." error="Está errado." />);
  expect(screen.getByLabelText('Nome').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Nome').getAttribute('aria-describedby')).toContain(screen.getByText('Está errado.').id);
});

it('Aviso: erro é alert, info e ok são status; próximo passo em linha própria', () => {
  render(<><Notice type="erro">falhou</Notice><Notice type="info">fyi</Notice><Notice type="ok" nextStep="siga">feito</Notice></>);
  expect(screen.getByRole('alert').textContent).toBe('falhou');
  const [info, ok] = screen.getAllByRole('status');
  expect(info.textContent).toBe('fyi');
  expect(ok.textContent).toBe('feitoPróximo passo: siga');
  expect(screen.getByText('Próximo passo: siga').tagName).toBe('P');
});

const ASK = { cid: 'O que é um CID?', contrato: 'O que é um contrato?', sepolia: 'O que é a Sepolia?', metamask: 'O que é a MetaMask?' } as const;

it.each([['cid', 'IPFS'], ['contrato', 'Sepolia'], ['sepolia', 'testes'], ['metamask', 'carteira']] as const)(
  'AjudaTermo %s: o "?" abre o cartão com a explicação', (term, snippet) => {
    render(<TermHelp termo={term} />);
    const button = screen.getByRole('button', { name: ASK[term] });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('note')).toBeNull();
    fireEvent.click(button);
    const card = screen.getByRole('note');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe(card.id);
    expect(card.textContent).toMatch(new RegExp(snippet));
  },
);

it('AjudaTermo: botão solto diz "O que é um contrato?"', () => {
  render(<TermHelp termo="contrato" />);
  expect(screen.getByRole('button', { name: 'O que é um contrato?' }).textContent).toContain('O que é um contrato?');
});

it('AjudaTermo: botão colado ao termo na frase tem nome "O que é contrato?"', () => {
  render(<p>Publique o <TermHelp termo="contrato" label="contrato" /> uma vez.</p>);
  expect(screen.getByText('contrato')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'O que é contrato?' })).toBeTruthy();
  expect(screen.queryByText('O que é um contrato?')).toBeNull();
});

it('AjudaTermo: "Entendi" fecha o cartão e devolve o foco ao "?"', () => {
  render(<TermHelp termo="contrato" />);
  const button = screen.getByRole('button', { name: 'O que é um contrato?' });
  fireEvent.click(button);
  fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));
  expect(screen.queryByRole('note')).toBeNull();
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(button);
});

it('AjudaTermo: Esc fecha o cartão e devolve o foco ao "?"; outras teclas não fecham', () => {
  render(<TermHelp termo="contrato" />);
  const button = screen.getByRole('button', { name: 'O que é um contrato?' });
  fireEvent.click(button);
  fireEvent.keyDown(document.body, { key: 'a' });
  expect(screen.getByRole('note')).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Entendi' }), { key: 'Escape' });
  expect(screen.queryByRole('note')).toBeNull();
  expect(document.activeElement).toBe(button);
});

it('AjudaTermo: só um cartão aberto por vez (abrir outro "?" fecha o primeiro)', () => {
  render(<><TermHelp termo="contrato" /><TermHelp termo="sepolia" /></>);
  const first = screen.getByRole('button', { name: 'O que é um contrato?' });
  const second = screen.getByRole('button', { name: 'O que é a Sepolia?' });
  fireEvent.click(first);
  fireEvent.click(second);
  expect(screen.getAllByRole('note')).toHaveLength(1);
  expect(screen.getByRole('note').textContent).toContain('rede de testes');
  expect(first.getAttribute('aria-expanded')).toBe('false');
  expect(second.getAttribute('aria-expanded')).toBe('true');
});

it('AjudaTermo: clicar fora fecha o cartão; clicar de novo no "?" também', () => {
  render(<TermHelp termo="contrato" />);
  const button = screen.getByRole('button', { name: 'O que é um contrato?' });
  fireEvent.click(button);
  fireEvent.mouseDown(document.body);
  expect(screen.queryByRole('note')).toBeNull();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(screen.queryByRole('note')).toBeNull();
});

it('PainelSessao: vazio, depois com carteira, contrato (link do explorador) e arte', () => {
  render(<SessionPanel />);
  expect(screen.getByText('— não conectada')).toBeTruthy();
  expect(screen.getByText('— ainda não publicado')).toBeTruthy();
  expect(screen.getByText('—')).toBeTruthy();
  cleanup();
  save({ conexao: { conta: ACCOUNT, chainId: 11155111, saldoWei: 1n }, contrato: CONTRACT, arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: false } });
  render(<SessionPanel />);
  expect(screen.getByText('0xAAAA…0001')).toBeTruthy();
  expect(screen.getByRole('link', { name: '0x7a3F…9c21' }).getAttribute('href')).toBe(`https://sepolia.etherscan.io/address/${CONTRACT}`);
  expect(screen.getByText('arte colada')).toBeTruthy(); // sem campos na Sessão (F7v1 P1-3)
});

it('PainelSessao (F7v1 P1-3): a arte mostra o título da equipe que a criou; arte colada, mesmo com campos velhos, diz "arte colada"', () => {
  const title = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
  save({ arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: false }, campos: [title] });
  render(<SessionPanel />);
  expect(screen.getByText('Equipe A')).toBeTruthy();
  expect(screen.queryByText('✓')).toBeNull();
  cleanup();
  save({ arte: { cidArte: 'a', cidJson: 'j', origem: 'colada', conferida: true }, campos: [title] }); // campos de outra arte não descrevem a colada
  render(<SessionPanel />);
  expect(screen.getByText('arte colada')).toBeTruthy();
});

it('PainelSessao: "Limpar a sessão deste computador" apaga a chave e diz que limpou', () => {
  save({ contrato: CONTRACT });
  render(<SessionPanel />);
  fireEvent.click(screen.getByText('Limpar a sessão deste computador'));
  expect(localStorage.getItem('espm.sessao.v1')).toBeNull();
  expect(readSession()).toEqual({ resultados: [] });
  expect(screen.getByRole('status').textContent).toBe('Sessão limpa neste computador.');
  expect(screen.getByText('— ainda não publicado')).toBeTruthy();
});

it('PainelSessao: "Limpar" é secundário discreto (nunca principal) e o aviso some ao reconectar', () => {
  render(<SessionPanel />);
  const clear = screen.getByText('Limpar a sessão deste computador');
  expect(clear.className).toContain('botao-discreto');
  expect(clear.className).not.toContain('botao-principal');
  fireEvent.click(clear);
  expect(screen.getByText('Sessão limpa neste computador.')).toBeTruthy();
  act(() => { save({ conexao: { conta: ACCOUNT, chainId: 11155111, saldoWei: 1n } }); });
  expect(screen.queryByText('Sessão limpa neste computador.')).toBeNull();
});

it('Modulo: link ← Início, título, o que faz/precisa e conteúdo; sem aviso da frase nem sessão (moram na casca), sem coluna lateral', () => {
  const { container } = render(<MemoryRouter><Module title="Tal módulo" does="Faz isto." needs="Precisa disso."><p>conteúdo</p></Module></MemoryRouter>);
  expect(screen.getByRole('link', { name: '← Início' }).getAttribute('href')).toBe('/');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tal módulo');
  expect(screen.getByText(/Faz isto\./)).toBeTruthy();
  expect(screen.getByText(/Precisa disso\./)).toBeTruthy();
  expect(screen.getByText('conteúdo')).toBeTruthy();
  expect(screen.queryByRole('note')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Sua sessão' })).toBeNull();
  expect(container.querySelector('aside, .ui-lateral, .ui-colunas')).toBeNull();
});

// T08-22: o jsdom não calcula layout; o que dá para travar é a regra no CSS e a classe no componente.
// A medida real (375 px) saiu de um Chromium sem janela, fora da suíte.
it('alvos de toque: o "?" (área de toque), "Entendi" e "← Início" têm 44px no CSS e a classe no componente', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/ui.css'), 'utf8');
  const rule = (selector: string) => css.split('\n').find((l) => l.startsWith(`${selector} {`)) ?? '';
  expect(css).toMatch(/\.ui-ajuda \.ui-ajuda-btn::after \{[^}]*inset:\s*-9px/); // 26 px + 9 + 9 = 44 px de toque
  expect(css).toMatch(/\.ui-ajuda \.ui-ajuda-ok \{[^}]*min-height:\s*44px/);
  expect(css).toMatch(/@media \(max-width: 640px\) \{\s*\.ui-ajuda-pop \{[^}]*bottom:\s*0/); // folha embaixo no celular
  expect(rule('.ui-voltar')).toMatch(/min-height:\s*44px/);
  expect(rule('.ui-voltar')).toMatch(/min-width:\s*44px/);
  render(<MemoryRouter><Module title="T" does="f" needs="p" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: '← Início' }).className).toBe('ui-voltar');
});

// T08-22: links do painel e "Publicar o contrato" com alvo de 44 px (regra no CSS + classe no componente).
it('ui-link-alvo: regra com min-height 44px; o link do contrato no painel leva a classe, e o link-botão "Ir para o passo 2" tem o alvo do .botao', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/ui.css'), 'utf8');
  const rule = css.split('\n').find((l) => l.startsWith('.ui-link-alvo {')) ?? '';
  expect(rule).toMatch(/min-height:\s*44px/);
  expect(rule).toMatch(/min-width:\s*44px/);
  expect(rule).toMatch(/display:\s*inline-flex/);
  save({ contrato: CONTRACT });
  const panel = render(<SessionPanel />);
  expect(panel.container.querySelector('a.ui-link-alvo')).toBeTruthy();
  cleanup();
  // o link do bloqueio "Antes, publique o contrato" é um .botao (link-botão): o alvo de 44 px vem da regra do .botao
  expect(css).toMatch(/\nbutton, \.botao \{[^}]*min-height:\s*44px/);
});
