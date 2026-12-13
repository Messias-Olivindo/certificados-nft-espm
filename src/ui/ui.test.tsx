import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gravar, lerSessao, limparSessao } from '../sessao/armazenamento';
import { AjudaTermo } from './AjudaTermo';
import { Aviso } from './Aviso';
import { Botao } from './Botao';
import { Campo } from './Campo';
import { Card } from './Card';
import { Modulo } from './Modulo';
import { Requisitos } from '../telas/inicio/Requisitos';
import { PainelSessao } from './PainelSessao';

vi.mock('../cadeia', async () => ({ cadeia: (await import('../contracts/mock')).cadeiaMock }));

const CONTA = '0xAAAA000000000000000000000000000000000001';
const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(cleanup);

it('Botao: secundário e type="button" por padrão; principal muda a classe; repassa props', () => {
  const clique = vi.fn();
  render(<><Botao onClick={clique}>a</Botao><Botao variante="principal" disabled>b</Botao><Botao type="submit">c</Botao></>);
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

it('Campo: rótulo ligado, ajuda e erro descrevem o campo, erro marca aria-invalid', () => {
  const { rerender } = render(<Campo rotulo="Nome" ajuda="Cole aqui." />);
  const campo = screen.getByLabelText('Nome');
  expect(campo.getAttribute('aria-invalid')).toBeNull();
  expect(campo.getAttribute('aria-describedby')).toBe(screen.getByText('Cole aqui.').id);
  rerender(<Campo rotulo="Nome" ajuda="Cole aqui." erro="Está errado." />);
  expect(screen.getByLabelText('Nome').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Nome').getAttribute('aria-describedby')).toContain(screen.getByText('Está errado.').id);
});

it('Aviso: erro é alert, info e ok são status; próximo passo em linha própria', () => {
  render(<><Aviso tipo="erro">falhou</Aviso><Aviso tipo="info">fyi</Aviso><Aviso tipo="ok" proximoPasso="siga">feito</Aviso></>);
  expect(screen.getByRole('alert').textContent).toBe('falhou');
  const [info, ok] = screen.getAllByRole('status');
  expect(info.textContent).toBe('fyi');
  expect(ok.textContent).toBe('feitoPróximo passo: siga');
  expect(screen.getByText('Próximo passo: siga').tagName).toBe('P');
});

it.each([['cid', 'IPFS'], ['contrato', 'Sepolia'], ['sepolia', 'testes'], ['metamask', 'carteira']] as const)(
  'AjudaTermo %s: abre e fecha o texto', (termo, trecho) => {
    render(<AjudaTermo termo={termo} />);
    const detalhes = document.querySelector('details')!;
    expect(detalhes.open).toBe(false);
    fireEvent.click(screen.getByText('o que é isso?'));
    expect(detalhes.open).toBe(true);
    expect(screen.getByText(new RegExp(trecho))).toBeTruthy();
    fireEvent.click(screen.getByText('o que é isso?'));
    expect(detalhes.open).toBe(false);
  },
);

it('PainelSessao: vazio, depois com carteira, contrato (link do explorador) e arte', () => {
  render(<PainelSessao />);
  expect(screen.getByText('— não conectada')).toBeTruthy();
  expect(screen.getByText('— ainda não publicado')).toBeTruthy();
  expect(screen.getByText('—')).toBeTruthy();
  cleanup();
  gravar({ conexao: { conta: CONTA, chainId: 11155111, saldoWei: 1n }, contrato: CONTRATO, arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: false } });
  render(<PainelSessao />);
  expect(screen.getByText('0xAAAA…0001')).toBeTruthy();
  expect(screen.getByRole('link', { name: '0x7a3F…9c21' }).getAttribute('href')).toBe(`https://sepolia.etherscan.io/address/${CONTRATO}`);
  expect(screen.getByText('arte colada')).toBeTruthy(); // sem campos na Sessão (F7v1 P1-3)
});

it('PainelSessao (F7v1 P1-3): a arte mostra o título da equipe que a criou; arte colada, mesmo com campos velhos, diz "arte colada"', () => {
  const titulo = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
  gravar({ arte: { cidArte: 'a', cidJson: 'j', origem: 'gerada', conferida: false }, campos: [titulo] });
  render(<PainelSessao />);
  expect(screen.getByText('Equipe A')).toBeTruthy();
  expect(screen.queryByText('✓')).toBeNull();
  cleanup();
  gravar({ arte: { cidArte: 'a', cidJson: 'j', origem: 'colada', conferida: true }, campos: [titulo] }); // campos de outra arte não descrevem a colada
  render(<PainelSessao />);
  expect(screen.getByText('arte colada')).toBeTruthy();
});

it('PainelSessao: "Limpar a sessão deste computador" apaga a chave e diz que limpou', () => {
  gravar({ contrato: CONTRATO });
  render(<PainelSessao />);
  fireEvent.click(screen.getByText('Limpar a sessão deste computador'));
  expect(localStorage.getItem('espm.sessao.v1')).toBeNull();
  expect(lerSessao()).toEqual({ resultados: [] });
  expect(screen.getByRole('status').textContent).toBe('Sessão limpa neste computador.');
  expect(screen.getByText('— ainda não publicado')).toBeTruthy();
});

it('PainelSessao: "Limpar" é secundário discreto (nunca principal) e o aviso some ao reconectar', () => {
  render(<PainelSessao />);
  const limpar = screen.getByText('Limpar a sessão deste computador');
  expect(limpar.className).toContain('botao-discreto');
  expect(limpar.className).not.toContain('botao-principal');
  fireEvent.click(limpar);
  expect(screen.getByText('Sessão limpa neste computador.')).toBeTruthy();
  act(() => { gravar({ conexao: { conta: CONTA, chainId: 11155111, saldoWei: 1n } }); });
  expect(screen.queryByText('Sessão limpa neste computador.')).toBeNull();
});

it('Modulo: link ← Início, título, o que faz/precisa, aviso fixo, conteúdo e sessão', () => {
  render(<MemoryRouter><Modulo titulo="Tal módulo" faz="Faz isto." precisa="Precisa disso."><p>conteúdo</p></Modulo></MemoryRouter>);
  expect(screen.getByRole('link', { name: '← Início' }).getAttribute('href')).toBe('/');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tal módulo');
  expect(screen.getByText(/Faz isto\./)).toBeTruthy();
  expect(screen.getByText(/Precisa disso\./)).toBeTruthy();
  expect(screen.getByRole('note').innerHTML).toBe('Este site <strong>nunca</strong> pede sua frase de recuperação.');
  expect(screen.getByText('conteúdo')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Sua sessão' })).toBeTruthy();
});

// T08-22: o jsdom não calcula layout; o que dá para travar é a regra no CSS e a classe no componente.
// A medida real (375 px) saiu de um Chromium sem janela, fora da suíte.
it('alvos de toque: "o que é isso?" e "← Início" têm min-height: 44px no CSS e a classe no componente', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/ui.css'), 'utf8');
  const regra = (seletor: string) => css.split('\n').find((l) => l.startsWith(`${seletor} {`)) ?? '';
  expect(regra('.ui-ajuda summary')).toMatch(/min-height:\s*44px/);
  expect(regra('.ui-ajuda summary')).toMatch(/display:\s*list-item/);
  expect(regra('.ui-voltar')).toMatch(/min-height:\s*44px/);
  expect(regra('.ui-voltar')).toMatch(/min-width:\s*44px/);
  render(<MemoryRouter><Modulo titulo="T" faz="f" precisa="p" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: '← Início' }).className).toBe('ui-voltar');
});

it('AjudaTermo: ESC com o foco dentro fecha o texto e devolve o foco ao "o que é isso?"', () => {
  render(<AjudaTermo termo="contrato" />);
  const detalhes = document.querySelector('details') as HTMLDetailsElement;
  const resumo = detalhes.querySelector('summary') as HTMLElement;
  detalhes.open = true;
  resumo.focus();
  fireEvent.keyDown(resumo, { key: 'Escape' });
  expect(detalhes.open).toBe(false);
  expect(document.activeElement).toBe(resumo);
  // ESC com o texto já fechado não faz nada
  fireEvent.keyDown(resumo, { key: 'Escape' });
  expect(detalhes.open).toBe(false);
});

it('AjudaTermo: outras teclas não fecham', () => {
  render(<AjudaTermo termo="contrato" />);
  const detalhes = document.querySelector('details') as HTMLDetailsElement;
  detalhes.open = true;
  fireEvent.keyDown(detalhes.querySelector('summary')!, { key: 'a' });
  expect(detalhes.open).toBe(true);
});

// T08-22: links do painel e "Publicar o contrato" com alvo de 44 px (regra no CSS + classe no componente).
it('ui-link-alvo: regra com min-height 44px; o link do contrato no painel e "Publicar o contrato" levam a classe', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/ui/ui.css'), 'utf8');
  const regra = css.split('\n').find((l) => l.startsWith('.ui-link-alvo {')) ?? '';
  expect(regra).toMatch(/min-height:\s*44px/);
  expect(regra).toMatch(/min-width:\s*44px/);
  expect(regra).toMatch(/display:\s*inline-flex/);
  gravar({ contrato: CONTRATO });
  const painel = render(<PainelSessao />);
  expect(painel.container.querySelector('a.ui-link-alvo')).toBeTruthy();
  cleanup();
  const req = render(<MemoryRouter><Requisitos conexao={undefined} contrato={undefined} /></MemoryRouter>);
  expect(req.container.querySelector('a.ui-link-alvo')?.textContent).toBe('Publicar o contrato');
});
