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

it.each([['cid', 'IPFS'], ['contrato', 'Sepolia'], ['sepolia', 'testes'], ['metamask', 'carteira']] as const)(
  'AjudaTermo %s: abre e fecha o texto', (term, snippet) => {
    render(<TermHelp termo={term} />);
    const details = document.querySelector('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByText('o que é isso?'));
    expect(details.open).toBe(true);
    expect(screen.getByText(new RegExp(snippet))).toBeTruthy();
    fireEvent.click(screen.getByText('o que é isso?'));
    expect(details.open).toBe(false);
  },
);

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
it('alvos de toque: "o que é isso?" e "← Início" têm min-height: 44px no CSS e a classe no componente', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/ui.css'), 'utf8');
  const rule = (selector: string) => css.split('\n').find((l) => l.startsWith(`${selector} {`)) ?? '';
  expect(rule('.ui-ajuda summary')).toMatch(/min-height:\s*44px/);
  expect(rule('.ui-ajuda summary')).toMatch(/display:\s*list-item/);
  expect(rule('.ui-voltar')).toMatch(/min-height:\s*44px/);
  expect(rule('.ui-voltar')).toMatch(/min-width:\s*44px/);
  render(<MemoryRouter><Module title="T" does="f" needs="p" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: '← Início' }).className).toBe('ui-voltar');
});

it('AjudaTermo: ESC com o foco dentro fecha o texto e devolve o foco ao "o que é isso?"', () => {
  render(<TermHelp termo="contrato" />);
  const details = document.querySelector('details') as HTMLDetailsElement;
  const summary = details.querySelector('summary') as HTMLElement;
  details.open = true;
  summary.focus();
  fireEvent.keyDown(summary, { key: 'Escape' });
  expect(details.open).toBe(false);
  expect(document.activeElement).toBe(summary);
  // ESC com o texto já fechado não faz nada
  fireEvent.keyDown(summary, { key: 'Escape' });
  expect(details.open).toBe(false);
});

it('AjudaTermo: outras teclas não fecham', () => {
  render(<TermHelp termo="contrato" />);
  const details = document.querySelector('details') as HTMLDetailsElement;
  details.open = true;
  fireEvent.keyDown(details.querySelector('summary')!, { key: 'a' });
  expect(details.open).toBe(true);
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
