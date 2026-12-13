import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gravar, lerSessao, limparSessao } from './armazenamento';
import { Conectar } from './Conectar';

const { cadeia } = vi.hoisted(() => ({ cadeia: { conectar: vi.fn(), estimar: vi.fn(), recuperarContratos: vi.fn(), checarContrato: vi.fn() } }));
vi.mock('../cadeia', () => ({ cadeia }));

const CONTA = '0xAAAA000000000000000000000000000000000001';
const CONEXAO = { conta: CONTA, chainId: 11155111, saldoWei: 5n };
beforeEach(() => {
  localStorage.clear(); limparSessao();
  cadeia.conectar.mockResolvedValue(CONEXAO);
  cadeia.estimar.mockResolvedValue({ custoWei: 1n, faltaWei: 0n });
  cadeia.recuperarContratos.mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

async function clicar() {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  return screen.findByRole('alert');
}

it.each([
  ['recusa (mensagem em inglês)', Object.assign(new Error('User rejected the request.'), { code: 4001 }), 'Você recusou o pedido na MetaMask.'],
  ['rede/fetch (mensagem em inglês)', new TypeError('Failed to fetch'), 'Não consegui falar com a rede. Tente de novo.'],
  ['outro erro', new Error('Internal JSON-RPC error.'), 'Algo deu errado. Tente de novo.'],
])('%s: aparece em português, sem a mensagem crua', async (_n, erro, esperado) => {
  cadeia.conectar.mockRejectedValue(erro);
  const alerta = await clicar();
  expect(alerta.textContent).toBe(esperado);
  expect(alerta.textContent).not.toMatch(/rejected|fetch|JSON-RPC/i);
  expect(lerSessao().conexao).toBeUndefined();
});

it('erro ao calcular o custo não parece falha de conexão', async () => {
  cadeia.estimar.mockRejectedValue(new Error('execution reverted'));
  const alerta = await clicar();
  expect(alerta.textContent).toBe('Conectei, mas não consegui calcular o custo. Tente de novo.');
});

it('conectar grava a conexão na Sessao e mostra conta, rede e saldo', async () => {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(lerSessao().conexao).toEqual(CONEXAO);
  expect(screen.getByText('0xAAAA…0001')).toBeTruthy();
  expect(screen.getByText('Sepolia')).toBeTruthy();
  expect(screen.getByText(/0\.0000 SepoliaETH/)).toBeTruthy();
});

it('rede diferente da Sepolia: mensagem de outra rede e nada é gravado', async () => {
  cadeia.conectar.mockResolvedValue({ ...CONEXAO, chainId: 1 });
  const alerta = await clicar();
  expect(alerta.textContent).toBe('Sua carteira está em outra rede. Troque para a Sepolia e clique de novo.');
  expect(lerSessao().conexao).toBeUndefined();
});

it('falta saldo: mostra quanto falta e o faucet', async () => {
  cadeia.estimar.mockResolvedValue({ custoWei: 3_000_000_000_000_000n, faltaWei: 2_000_000_000_000_000n });
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  expect((await screen.findByText(/Faltam 0\.0020 SepoliaETH/)).textContent).toContain('faucet');
  expect(screen.getByRole('link', { name: /faucet/ }).getAttribute('href')).toMatch(/^https:/);
});

const GUARDADO = '0x7a3F000000000000000000000000000000009c21';
const AVISO = 'O contrato guardado neste navegador não é desta carteira e foi descartado.';

async function conectarComContrato() {
  gravar({ contrato: GUARDADO, resultados: [{ membro: CONTA, status: 'emitido', tokenId: 1n }] });
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await waitFor(() => expect(cadeia.recuperarContratos).toHaveBeenCalled());
}

it('contrato guardado que não é desta carteira: é descartado (com os resultados) e o aviso aparece', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  await conectarComContrato();
  expect(cadeia.checarContrato).toHaveBeenCalledWith(GUARDADO);
  expect(lerSessao().contrato).toBeUndefined();
  expect(lerSessao().resultados).toEqual([]);
  expect(lerSessao().conexao).toEqual(CONEXAO);
  expect(await screen.findByText(AVISO)).toBeTruthy();
});

it('contrato guardado que é desta carteira: fica, sem aviso', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  await conectarComContrato();
  expect(lerSessao().contrato).toBe(GUARDADO);
  expect(lerSessao().resultados).toHaveLength(1);
  expect(screen.queryByText(AVISO)).toBeNull();
});

it('checagem que falha por rede não é veredito: o contrato fica', async () => {
  cadeia.checarContrato.mockRejectedValue(new TypeError('Failed to fetch'));
  await conectarComContrato();
  expect(lerSessao().contrato).toBe(GUARDADO);
  expect(screen.queryByText(AVISO)).toBeNull();
});

it('recuperação: "Continuar com o contrato" grava o contrato na Sessao e chama onContrato', async () => {
  cadeia.recuperarContratos.mockResolvedValue([GUARDADO]);
  const onContrato = vi.fn();
  render(<Conectar onContrato={onContrato} />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByText(`Continuar com o contrato ${GUARDADO}`));
  expect(lerSessao().contrato).toBe(GUARDADO);
  expect(onContrato).toHaveBeenCalledWith(GUARDADO);
});

it('não há mais botão de passo seguinte', async () => {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(screen.queryByText(/preparar o certificado/)).toBeNull();
});

it('conectou na rede certa: aviso ok com a conta abreviada e a rede; some no clique seguinte', async () => {
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  const ok = await screen.findByText('Conectado: conta 0xAAAA…0001 na rede Sepolia.');
  expect(ok.className).toContain('ui-aviso-ok');
  cadeia.conectar.mockReturnValue(new Promise(() => undefined));
  fireEvent.click(screen.getByText('Conectar de novo'));
  expect(screen.queryByText(/^Conectado:/)).toBeNull();
});

it('falhou: sem aviso ok', async () => {
  cadeia.conectar.mockRejectedValue(new Error('Internal JSON-RPC error.'));
  await clicar();
  expect(screen.queryByText(/^Conectado:/)).toBeNull();
});

// ---- F7v1 P1-4: trocar de carteira pergunta pela arte guardada (nada é apagado sem o clique) ----
const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
const TITULO = { id: 'titulo', rotulo: 'Título', valor: 'Equipe A', naImagem: true, x: 50, y: 28, tamanho: 'G', cor: 'escura' } as const;
const ARTE_A = { cidArte: 'bafyArteA', cidJson: 'bafyJsonA', origem: 'gerada', conferida: false } as const;
async function conectarComContratoDeOutra(sessao: Parameters<typeof gravar>[0]) {
  cadeia.checarContrato.mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  gravar({ contrato: CONTRATO, ...sessao });
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('O contrato guardado neste navegador não é desta carteira e foi descartado.');
}

it('P1-4: contrato de outra carteira descartado + arte na Sessão: pergunta com o título e 2 botões; nada é apagado ainda', async () => {
  await conectarComContratoDeOutra({ arte: ARTE_A, campos: [TITULO] });
  expect(screen.getByText('A arte guardada (Equipe A) pode ser de outra equipe. É da sua?')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'É nossa, manter' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Não é, descartar a arte' })).toBeTruthy();
  expect(lerSessao().arte).toEqual(ARTE_A);
  expect(lerSessao().campos).toHaveLength(1);
});

it('P1-4: "Não é, descartar a arte" apaga arte e campos da Sessão e a pergunta some', async () => {
  await conectarComContratoDeOutra({ arte: ARTE_A, campos: [TITULO] });
  fireEvent.click(screen.getByRole('button', { name: 'Não é, descartar a arte' }));
  expect(lerSessao().arte).toBeUndefined();
  expect(lerSessao().campos).toBeUndefined();
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
});

it('P1-4: "É nossa, manter" deixa arte e campos iguais e a pergunta some', async () => {
  await conectarComContratoDeOutra({ arte: ARTE_A, campos: [TITULO] });
  fireEvent.click(screen.getByRole('button', { name: 'É nossa, manter' }));
  expect(lerSessao().arte).toEqual(ARTE_A);
  expect(lerSessao().campos).toHaveLength(1);
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
});

it('P1-4: arte colada (sem campos) pergunta como "arte colada"; sem arte, só o aviso de hoje, sem pergunta', async () => {
  await conectarComContratoDeOutra({ arte: { ...ARTE_A, origem: 'colada' } });
  expect(screen.getByText('A arte guardada (arte colada) pode ser de outra equipe. É da sua?')).toBeTruthy();
  cleanup(); limparSessao();
  await conectarComContratoDeOutra({});
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
  expect(screen.queryByRole('button', { name: /descartar a arte/ })).toBeNull();
});

it('P1-4: contrato da mesma carteira (ok) não pergunta nada e guarda a arte', async () => {
  cadeia.checarContrato.mockResolvedValue({ ok: true, reconhecido: true });
  gravar({ contrato: CONTRATO, arte: ARTE_A, campos: [TITULO] });
  render(<Conectar />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Conectar de novo');
  expect(screen.queryByText(/pode ser de outra equipe/)).toBeNull();
  expect(lerSessao().arte).toEqual(ARTE_A);
});
