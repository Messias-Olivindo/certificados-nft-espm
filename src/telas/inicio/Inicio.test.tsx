import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Sessao } from '../../contracts/sessao';
import { gravar, limparSessao } from '../../sessao/armazenamento';
import { Inicio } from './Inicio';

vi.mock('../../cadeia', async () => ({ cadeia: (await import('../../contracts/mock')).cadeiaMock }));

const A = '0xAAAA000000000000000000000000000000000001';
const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
const CONEXAO = { conta: A, chainId: 11155111, saldoWei: 1n } as const;
const ARTE = { cidArte: 'bafyARTE', cidJson: 'bafyJSON', origem: 'gerada', conferida: true } as const;
const NOMES = ['Criar o certificado', 'Publicar o contrato', 'Entregar aos membros', 'Prova e kit', 'Mostrar no seu site'];

beforeEach(() => { localStorage.clear(); limparSessao(); });
afterEach(cleanup);

function Local() { const l = useLocation(); return <p data-testid="local">{l.pathname + l.search}</p>; }
function montar(s: Partial<Sessao> = {}) {
  gravar(s);
  render(
    <MemoryRouter>
      <Routes><Route path="/" element={<Inicio />} /><Route path="*" element={<Local />} /></Routes>
    </MemoryRouter>,
  );
}
const estadoDe = (nome: string) => within(screen.getByRole('region', { name: nome })).getByText(/Feito|Falta:/).textContent;

it('título, aviso fixo e os 5 cards com o que faz e o que precisa', () => {
  montar();
  expect(screen.getByRole('note').textContent).toBe('Este site nunca pede sua frase de recuperação.');
  for (const n of NOMES) {
    const card = within(screen.getByRole('region', { name: n }));
    expect(card.getByText(/Precisa:/)).toBeTruthy();
    expect(card.getByRole('link')).toBeTruthy();
  }
  expect(within(screen.getByRole('list')).getAllByRole('region')).toHaveLength(5); // fora da lista fica só o Conectar
  expect(document.body.textContent).not.toMatch(/CID|metadado/i);
});

it('sessão vazia: tudo falta, com o que falta', () => {
  montar();
  expect(estadoDe('Criar o certificado')).toBe('Falta: criar a arte e as informações');
  expect(estadoDe('Publicar o contrato')).toBe('Falta: conectar a carteira e publicar o contrato');
  expect(estadoDe('Entregar aos membros')).toBe('Falta: conectar a carteira, publicar o contrato e conferir a arte');
  expect(estadoDe('Prova e kit')).toBe('Falta: publicar o contrato e emitir os certificados');
  expect(estadoDe('Mostrar no seu site')).toBe('Falta: o endereço do contrato');
});

it('só conectada: Publicar pede só o contrato', () => {
  montar({ conexao: CONEXAO });
  expect(estadoDe('Publicar o contrato')).toBe('Falta: publicar o contrato');
});

it('com arte: Criar feito; Emitir ainda pede carteira e contrato, não a arte', () => {
  montar({ arte: ARTE });
  expect(estadoDe('Criar o certificado')).toBe('✓ Feito · arte colada'); // sem campos na Sessão (F7v1 P1-3)
  expect(estadoDe('Entregar aos membros')).toBe('Falta: conectar a carteira e publicar o contrato');
});

it('F7v1 P1-3: o card Criar diz de quem é a arte (título dos campos da Sessão); arte colada não herda o título de campos velhos', () => {
  const titulo = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
  montar({ arte: ARTE, campos: [titulo] });
  expect(estadoDe('Criar o certificado')).toBe('✓ Feito · Equipe A');
  cleanup(); limparSessao();
  montar({ arte: { ...ARTE, origem: 'colada' }, campos: [titulo] });
  expect(estadoDe('Criar o certificado')).toBe('✓ Feito · arte colada');
});

it('arte ainda não conferida (gerada): Emitir pede conferir a arte', () => {
  montar({ conexao: CONEXAO, contrato: CONTRATO, arte: { ...ARTE, conferida: false } });
  expect(estadoDe('Entregar aos membros')).toBe('Falta: conferir a arte');
});

it('com contrato: Publicar e Mostrar no seu site feitos; Prova ainda falta emitir', () => {
  montar({ contrato: CONTRATO });
  expect(estadoDe('Publicar o contrato')).toBe('✓ Feito · contrato 0x7a3F…9c21');
  expect(estadoDe('Mostrar no seu site')).toBe('✓ Feito');
  expect(estadoDe('Prova e kit')).toBe('Falta: emitir os certificados');
});

it('tudo pronto menos a emissão: Emitir diz "emitir os certificados"', () => {
  montar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE });
  expect(estadoDe('Entregar aos membros')).toBe('Falta: emitir os certificados');
});

it('com resultado emitido: Entregar e Prova feitos; só "falhou" não conta', () => {
  montar({ conexao: CONEXAO, contrato: CONTRATO, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] });
  expect(estadoDe('Entregar aos membros')).toBe('✓ Feito · 1 emitido');
  expect(estadoDe('Prova e kit')).toBe('✓ Feito');
  cleanup();
  limparSessao();
  montar({ conexao: CONEXAO, contrato: CONTRATO, resultados: [{ membro: A, status: 'falhou' }] });
  expect(estadoDe('Entregar aos membros')).not.toMatch(/^✓ Feito/);
  expect(estadoDe('Prova e kit')).toBe('Falta: emitir os certificados');
});

it('T08-10: Feito mostra o contrato abreviado e quantos foram emitidos (falhou não conta)', () => {
  montar({
    conexao: CONEXAO, contrato: CONTRATO,
    resultados: [{ membro: A, status: 'emitido', tokenId: 0n }, { membro: A, status: 'emitido', tokenId: 1n }, { membro: A, status: 'falhou' }],
  });
  expect(estadoDe('Publicar o contrato')).toBe('✓ Feito · contrato 0x7a3F…9c21');
  expect(estadoDe('Entregar aos membros')).toBe('✓ Feito · 2 emitidos');
  expect(estadoDe('Prova e kit')).toBe('✓ Feito');
  expect(estadoDe('Mostrar no seu site')).toBe('✓ Feito');
});

it('link da integração: sem contrato, com contrato, com contrato e cidJson', () => {
  montar();
  expect(screen.getByRole('link', { name: 'Abrir: Mostrar no seu site' }).getAttribute('href')).toBe('/integracao');
  cleanup();
  montar({ contrato: CONTRATO });
  expect(screen.getByRole('link', { name: 'Abrir: Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${CONTRATO}`);
  cleanup();
  montar({ contrato: CONTRATO, arte: ARTE });
  expect(screen.getByRole('link', { name: 'Abrir: Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${CONTRATO}&cid=bafyJSON`);
});

it.each([
  ['Criar o certificado', '/criar'], ['Publicar o contrato', '/publicar'], ['Entregar aos membros', '/emitir'],
  ['Prova e kit', '/prova'], ['Mostrar no seu site', '/integracao'],
])('clicar em "%s" abre %s, sem nada bloqueado', (nome, rota) => {
  montar();
  fireEvent.click(screen.getByRole('link', { name: `Abrir: ${nome}` }));
  expect(screen.getByTestId('local').textContent).toBe(rota);
});

// T08-06: 1 botão principal por tela.
const principais = () => document.querySelectorAll('.botao-principal');

it('sem conexão: o único principal é o "Conectar MetaMask"; os "Abrir" são secundários', () => {
  montar();
  expect(principais()).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Conectar MetaMask' }).className).toContain('botao-principal');
  for (const n of NOMES) expect(screen.getByRole('link', { name: `Abrir: ${n}` }).className).not.toContain('botao-principal');
});

it('com conexão: o "Abrir" do primeiro card com "Falta" é o principal (e só ele)', () => {
  montar({ conexao: CONEXAO, arte: ARTE }); // Criar feito; Publicar falta
  expect(screen.queryByRole('button', { name: /Conectar MetaMask/ })).toBeNull();
  expect(principais()).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Abrir: Publicar o contrato' }).className).toContain('botao-principal');
});

it('com conexão e tudo feito: o principal é o "Abrir" do primeiro card', () => {
  montar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE, resultados: [{ membro: A, status: 'emitido', tokenId: 0n }] });
  expect(principais()).toHaveLength(1);
  expect(screen.getByRole('link', { name: 'Abrir: Criar o certificado' }).className).toContain('botao-principal');
});

// T08-23: Espaço ativa o "Abrir" do card (o card é um link; só Enter ativava). O jsdom não faz o clique do Enter sozinho,
// então o Enter fica de fora: o teste prova que o Espaço navega UMA vez e que o `preventDefault` evita a rolagem da página.
it('Espaço no "Abrir" navega para a rota do card, uma vez, sem rolar a página', () => {
  montar();
  const link = screen.getByRole('link', { name: 'Abrir: Publicar o contrato' });
  link.focus();
  const solto = fireEvent.keyDown(link, { key: ' ' });
  expect(solto).toBe(false); // preventDefault chamado
  expect(screen.getByTestId('local').textContent).toBe('/publicar');
});

it('outras teclas não navegam (Enter fica com o clique nativo do link)', () => {
  montar();
  const link = screen.getByRole('link', { name: 'Abrir: Publicar o contrato' });
  expect(fireEvent.keyDown(link, { key: 'Enter' })).toBe(true);
  expect(fireEvent.keyDown(link, { key: 'a' })).toBe(true);
  expect(screen.queryByTestId('local')).toBeNull();
});
