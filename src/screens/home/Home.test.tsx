import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Session } from '../../contracts/session';
import { save, clearSession } from '../../session/storage';
import { Home } from './Home';

vi.mock('../../chain', async () => ({ chain: (await import('../../contracts/mock')).mockChain }));

const A = '0xAAAA000000000000000000000000000000000001';
const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
const CONNECTION = { conta: A, chainId: 11155111, saldoWei: 1n } as const;
const ARTWORK = { cidArte: 'bafyARTE', cidJson: 'bafyJSON', origem: 'gerada', conferida: true } as const;
const NAMES = ['Criar o certificado', 'Publicar o contrato', 'Entregar aos membros', 'Prova e kit', 'Mostrar no seu site'];

beforeEach(() => { localStorage.clear(); clearSession(); });
afterEach(cleanup);

function Local() { const l = useLocation(); return <p data-testid="local">{l.pathname + l.search}</p>; }
function build(s: Partial<Session> = {}) {
  save(s);
  render(
    <MemoryRouter>
      <Routes><Route path="/" element={<Home />} /><Route path="*" element={<Local />} /></Routes>
    </MemoryRouter>,
  );
}
const row = (name: string) => within(screen.getByRole('link', { name: `Abrir: ${name}` }).closest('li')!);
const stateOf = (name: string) => row(name).queryByText(/Pronto/)?.textContent ?? null;
const next = () => within(screen.getByRole('region', { name: 'Próximo passo' }));
const principals = () => document.querySelectorAll('.botao-principal');

it('título, os 5 passos com o que faz, sem aviso próprio (a frase mora na casca), sem Conectar e sem "CID"', () => {
  build();
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Certificados da sua equipe');
  expect(screen.getByRole('heading', { name: 'Os 5 passos' })).toBeTruthy();
  for (const n of NAMES) expect(row(n).getByText(n)).toBeTruthy();
  expect(screen.getAllByRole('link', { name: /^Abrir: / })).toHaveLength(5);
  expect(row('Criar o certificado').getByText('Monta a arte e as informações do certificado.')).toBeTruthy();
  expect(screen.queryByRole('note')).toBeNull(); // a frase de recuperação aparece uma vez só, na casca
  expect(screen.queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull(); // a carteira mora só no topo
  expect(document.body.textContent).not.toMatch(/CID|metadado/i);
});

it('(e) sem "Falta:" e sem vermelho no Início, em nenhum estado', () => {
  for (const s of [{}, { conexao: CONNECTION }, { arte: ARTWORK }, { contrato: CONTRACT }, { conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK }] as Partial<Session>[]) {
    build(s);
    expect(document.body.textContent).not.toMatch(/Falta/i);
    expect(document.querySelector('.ui-estado-falta')).toBeNull();
    cleanup(); clearSession();
  }
});

it('sessão vazia: nada pronto; o cartão "Próximo passo" é Criar, com "Começar" que leva a /criar', () => {
  build();
  for (const n of NAMES) expect(stateOf(n)).toBeNull();
  expect(next().getByRole('heading', { level: 3 }).textContent).toBe('Criar o certificado');
  expect(next().getByText('Monta a arte e as informações do certificado.')).toBeTruthy();
  fireEvent.click(next().getByRole('link', { name: 'Começar' }));
  expect(screen.getByTestId('local').textContent).toBe('/criar');
});

it('(d) só conectada (nada feito de verdade): continua "Começar"; com arte, contrato ou emitidos vira "Continuar"', () => {
  build({ conexao: CONNECTION });
  expect(next().getByRole('link', { name: 'Começar' })).toBeTruthy();
  expect(next().queryByRole('link', { name: 'Continuar' })).toBeNull();
  for (const s of [{ arte: ARTWORK }, { contrato: CONTRACT }, { resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] }] as Partial<Session>[]) {
    cleanup(); clearSession();
    build(s);
    expect(next().getByRole('link', { name: 'Continuar' })).toBeTruthy();
    expect(next().queryByRole('link', { name: 'Começar' })).toBeNull();
  }
  cleanup(); clearSession();
  build({ resultados: [{ membro: A, status: 'falhou' }] }); // falhou não é "feito"
  expect(next().getByRole('link', { name: 'Começar' })).toBeTruthy();
});

it('com arte e sem carteira: o próximo passo é Publicar e o botão leva a /publicar (o bloqueio de lá explica a carteira; nada de "Conectar" aqui)', () => {
  build({ arte: ARTWORK });
  expect(next().getByRole('heading', { level: 3 }).textContent).toBe('Publicar o contrato');
  expect(screen.queryByRole('button', { name: /Conectar/ })).toBeNull();
  fireEvent.click(next().getByRole('link', { name: 'Continuar' }));
  expect(screen.getByTestId('local').textContent).toBe('/publicar');
});

it('(c) F7v1 P1-3: Criar mostra "✓ Pronto · <título da arte>" (título dos campos da Sessão); arte colada não herda o título de campos velhos', () => {
  const title = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
  build({ arte: ARTWORK, campos: [title] });
  expect(stateOf('Criar o certificado')).toBe('✓ Pronto · Equipe A');
  cleanup(); clearSession();
  build({ arte: { ...ARTWORK, origem: 'colada' }, campos: [title] });
  expect(stateOf('Criar o certificado')).toBe('✓ Pronto · arte colada');
});

it('Pronto com detalhe: contrato abreviado e quantos foram emitidos (falhou não conta); a linha da vez não some da lista', () => {
  build({
    conexao: CONNECTION, contrato: CONTRACT,
    resultados: [{ membro: A, status: 'emitido', tokenId: 0n }, { membro: A, status: 'emitido', tokenId: 1n }, { membro: A, status: 'falhou' }],
  });
  expect(stateOf('Publicar o contrato')).toBe('✓ Pronto · contrato 0x7a3F…9c21');
  expect(stateOf('Entregar aos membros')).toBe('✓ Pronto · 2 emitidos');
  expect(stateOf('Prova e kit')).toBe('✓ Pronto');
  expect(stateOf('Mostrar no seu site')).toBe('✓ Pronto');
  expect(stateOf('Criar o certificado')).toBeNull(); // sem arte: pendente, e a linha continua na lista
  expect(next().getByRole('heading', { level: 3 }).textContent).toBe('Criar o certificado');
  expect(screen.getAllByRole('link', { name: /^Abrir: / })).toHaveLength(5);
});

it('só "falhou" não deixa Entregar nem Prova prontos', () => {
  build({ conexao: CONNECTION, contrato: CONTRACT, resultados: [{ membro: A, status: 'falhou' }] });
  expect(stateOf('Entregar aos membros')).toBeNull();
  expect(stateOf('Prova e kit')).toBeNull();
});

it('tudo pronto: o cartão volta ao primeiro passo, com "Continuar", e os 5 estão "Pronto"', () => {
  build({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] });
  expect(next().getByRole('heading', { level: 3 }).textContent).toBe('Criar o certificado');
  expect(next().getByRole('link', { name: 'Continuar' })).toBeTruthy();
  for (const n of NAMES) expect(stateOf(n)).toMatch(/^✓ Pronto/);
});

it('link da integração: sem contrato, com contrato, com contrato e cidJson', () => {
  build();
  expect(screen.getByRole('link', { name: 'Abrir: Mostrar no seu site' }).getAttribute('href')).toBe('/integracao');
  cleanup();
  build({ contrato: CONTRACT });
  expect(screen.getByRole('link', { name: 'Abrir: Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${CONTRACT}`);
  cleanup();
  build({ contrato: CONTRACT, arte: ARTWORK });
  expect(screen.getByRole('link', { name: 'Abrir: Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${CONTRACT}&cid=bafyJSON`);
});

it.each([
  ['Criar o certificado', '/criar'], ['Publicar o contrato', '/publicar'], ['Entregar aos membros', '/emitir'],
  ['Prova e kit', '/prova'], ['Mostrar no seu site', '/integracao'],
])('clicar em "%s" abre %s, sem nada bloqueado', (name, route) => {
  build();
  fireEvent.click(screen.getByRole('link', { name: `Abrir: ${name}` }));
  expect(screen.getByTestId('local').textContent).toBe(route);
});

// T08-06 / (h): 1 botão principal por tela; é o do cartão "Próximo passo". Os "Abrir" da lista são secundários.
it.each([
  ['vazia', {}],
  ['só conectada', { conexao: CONNECTION }],
  ['com arte', { arte: ARTWORK }],
  ['tudo pronto', { conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] }],
] as [string, Partial<Session>][])('(h) sessão %s: um único botão principal, o do cartão "Próximo passo"', (_n, s) => {
  build(s);
  expect(principals()).toHaveLength(1);
  expect(next().getByRole('link', { name: /^(Começar|Continuar)$/ }).className).toContain('botao-principal');
  for (const n of NAMES) expect(screen.getByRole('link', { name: `Abrir: ${n}` }).className).not.toContain('botao-principal');
});

// T08-23: Espaço ativa o "Abrir" da linha (o link; só Enter ativava). O jsdom não faz o clique do Enter sozinho,
// então o Enter fica de fora: o teste prova que o Espaço navega UMA vez e que o `preventDefault` evita a rolagem da página.
it('Espaço no "Abrir" navega para a rota do passo, uma vez, sem rolar a página', () => {
  build();
  const link = screen.getByRole('link', { name: 'Abrir: Publicar o contrato' });
  link.focus();
  const dropped = fireEvent.keyDown(link, { key: ' ' });
  expect(dropped).toBe(false); // preventDefault chamado
  expect(screen.getByTestId('local').textContent).toBe('/publicar');
});

it('Espaço no botão principal ("Começar") também navega', () => {
  build();
  expect(fireEvent.keyDown(next().getByRole('link', { name: 'Começar' }), { key: ' ' })).toBe(false);
  expect(screen.getByTestId('local').textContent).toBe('/criar');
});

it('outras teclas não navegam (Enter fica com o clique nativo do link)', () => {
  build();
  const link = screen.getByRole('link', { name: 'Abrir: Publicar o contrato' });
  expect(fireEvent.keyDown(link, { key: 'Enter' })).toBe(true);
  expect(fireEvent.keyDown(link, { key: 'a' })).toBe(true);
  expect(screen.queryByTestId('local')).toBeNull();
});
