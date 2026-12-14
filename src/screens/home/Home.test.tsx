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
const stateOf = (name: string) => within(screen.getByRole('region', { name })).getByText(/Feito|Falta:/).textContent;

it('título, aviso fixo e os 5 cards com o que faz e o que precisa', () => {
  build();
  expect(screen.getByRole('note').textContent).toBe('Este site nunca pede sua frase de recuperação.');
  for (const n of NAMES) {
    const card = within(screen.getByRole('region', { name: n }));
    expect(card.getByText(/Precisa:/)).toBeTruthy();
    expect(card.getByRole('link')).toBeTruthy();
  }
  expect(within(screen.getByRole('list')).getAllByRole('region')).toHaveLength(5); // fora da lista fica só o Conectar
  expect(document.body.textContent).not.toMatch(/CID|metadado/i);
});

it('sessão vazia: tudo falta, com o que falta', () => {
  build();
  expect(stateOf('Criar o certificado')).toBe('Falta: criar a arte e as informações');
  expect(stateOf('Publicar o contrato')).toBe('Falta: conectar a carteira e publicar o contrato');
  expect(stateOf('Entregar aos membros')).toBe('Falta: conectar a carteira, publicar o contrato e conferir a arte');
  expect(stateOf('Prova e kit')).toBe('Falta: publicar o contrato e emitir os certificados');
  expect(stateOf('Mostrar no seu site')).toBe('Falta: o endereço do contrato');
});

it('só conectada: Publicar pede só o contrato', () => {
  build({ conexao: CONNECTION });
  expect(stateOf('Publicar o contrato')).toBe('Falta: publicar o contrato');
});

it('com arte: Criar feito; Emitir ainda pede carteira e contrato, não a arte', () => {
  build({ arte: ARTWORK });
  expect(stateOf('Criar o certificado')).toBe('✓ Feito · arte colada'); // sem campos na Sessão (F7v1 P1-3)
  expect(stateOf('Entregar aos membros')).toBe('Falta: conectar a carteira e publicar o contrato');
});

it('F7v1 P1-3: o card Criar diz de quem é a arte (título dos campos da Sessão); arte colada não herda o título de campos velhos', () => {
  const title = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
  build({ arte: ARTWORK, campos: [title] });
  expect(stateOf('Criar o certificado')).toBe('✓ Feito · Equipe A');
  cleanup(); clearSession();
  build({ arte: { ...ARTWORK, origem: 'colada' }, campos: [title] });
  expect(stateOf('Criar o certificado')).toBe('✓ Feito · arte colada');
});

it('arte ainda não conferida (gerada): Emitir pede conferir a arte', () => {
  build({ conexao: CONNECTION, contrato: CONTRACT, arte: { ...ARTWORK, conferida: false } });
  expect(stateOf('Entregar aos membros')).toBe('Falta: conferir a arte');
});

it('com contrato: Publicar e Mostrar no seu site feitos; Prova ainda falta emitir', () => {
  build({ contrato: CONTRACT });
  expect(stateOf('Publicar o contrato')).toBe('✓ Feito · contrato 0x7a3F…9c21');
  expect(stateOf('Mostrar no seu site')).toBe('✓ Feito');
  expect(stateOf('Prova e kit')).toBe('Falta: emitir os certificados');
});

it('tudo pronto menos a emissão: Emitir diz "emitir os certificados"', () => {
  build({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK });
  expect(stateOf('Entregar aos membros')).toBe('Falta: emitir os certificados');
});

it('com resultado emitido: Entregar e Prova feitos; só "falhou" não conta', () => {
  build({ conexao: CONNECTION, contrato: CONTRACT, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] });
  expect(stateOf('Entregar aos membros')).toBe('✓ Feito · 1 emitido');
  expect(stateOf('Prova e kit')).toBe('✓ Feito');
  cleanup();
  clearSession();
  build({ conexao: CONNECTION, contrato: CONTRACT, resultados: [{ membro: A, status: 'falhou' }] });
  expect(stateOf('Entregar aos membros')).not.toMatch(/^✓ Feito/);
  expect(stateOf('Prova e kit')).toBe('Falta: emitir os certificados');
});

it('T08-10: Feito mostra o contrato abreviado e quantos foram emitidos (falhou não conta)', () => {
  build({
    conexao: CONNECTION, contrato: CONTRACT,
    resultados: [{ membro: A, status: 'emitido', tokenId: 0n }, { membro: A, status: 'emitido', tokenId: 1n }, { membro: A, status: 'falhou' }],
  });
  expect(stateOf('Publicar o contrato')).toBe('✓ Feito · contrato 0x7a3F…9c21');
  expect(stateOf('Entregar aos membros')).toBe('✓ Feito · 2 emitidos');
  expect(stateOf('Prova e kit')).toBe('✓ Feito');
  expect(stateOf('Mostrar no seu site')).toBe('✓ Feito');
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

// T08-06: 1 botão principal por tela.
const main = () => document.querySelectorAll('.botao-principal');

it('sem conexão: o único principal é o "Conectar MetaMask"; os "Abrir" são secundários', () => {
  build();
  expect(main()).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Conectar MetaMask' }).className).toContain('botao-principal');
  for (const n of NAMES) expect(screen.getByRole('link', { name: `Abrir: ${n}` }).className).not.toContain('botao-principal');
});

it('com conexão: o "Abrir" do primeiro card com "Falta" é o principal (e só ele)', () => {
  build({ conexao: CONNECTION, arte: ARTWORK }); // Criar feito; Publicar falta
  expect(screen.queryByRole('button', { name: /Conectar MetaMask/ })).toBeNull();
  expect(main()).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Abrir: Publicar o contrato' }).className).toContain('botao-principal');
});

it('com conexão e tudo feito: o principal é o "Abrir" do primeiro card', () => {
  build({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] });
  expect(main()).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Abrir: Criar o certificado' }).className).toContain('botao-principal');
});

// T08-23: Espaço ativa o "Abrir" do card (o card é um link; só Enter ativava). O jsdom não faz o clique do Enter sozinho,
// então o Enter fica de fora: o teste prova que o Espaço navega UMA vez e que o `preventDefault` evita a rolagem da página.
it('Espaço no "Abrir" navega para a rota do card, uma vez, sem rolar a página', () => {
  build();
  const link = screen.getByRole('link', { name: 'Abrir: Publicar o contrato' });
  link.focus();
  const dropped = fireEvent.keyDown(link, { key: ' ' });
  expect(dropped).toBe(false); // preventDefault chamado
  expect(screen.getByTestId('local').textContent).toBe('/publicar');
});

it('outras teclas não navegam (Enter fica com o clique nativo do link)', () => {
  build();
  const link = screen.getByRole('link', { name: 'Abrir: Publicar o contrato' });
  expect(fireEvent.keyDown(link, { key: 'Enter' })).toBe(true);
  expect(fireEvent.keyDown(link, { key: 'a' })).toBe(true);
  expect(screen.queryByTestId('local')).toBeNull();
});
