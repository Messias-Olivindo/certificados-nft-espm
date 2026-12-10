import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Assistente } from './Assistente';
import * as conferir from '../../metadado/conferirCids';

vi.mock('../../cadeia', async () => ({ cadeia: (await import('../../contracts/mock')).cadeiaMock }));

afterEach(() => { cleanup(); localStorage.clear(); });

it('aviso da frase de recuperação sempre visível', () => {
  render(<Assistente />);
  expect(screen.getByRole('note').textContent).toContain('nunca pede sua frase de recuperação');
});

it('"Já tenho contrato" sem CIDs conferidos não chega à emissão', async () => {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/Continuar com o contrato/);
  fireEvent.click(screen.getByText(/Continuar com o contrato/));
  expect(screen.getByText(/Antes de emitir, confira os CIDs/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Emitir' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
});

const CID = 'bafy' + 'a'.repeat(52);
const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
const MEMBRO = '0x51bE0000000000000000000000000000000004aa';

async function irAoPasso4() {
  localStorage.setItem('espm.assistente.v1', JSON.stringify({ cidArte: CID, cidJson: CID, contrato: CONTRATO }));
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/Continuar com o contrato/);
  fireEvent.click(screen.getByText('Já tenho contrato'));
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: CONTRATO } });
  fireEvent.click(screen.getByText('Checar contrato'));
  await screen.findByRole('heading', { name: 'Emitir certificados' });
}

const naProva = async () => {
  await screen.findByText('Abrir no Remix');
  expect(screen.getByText('Prova', { selector: 'li' }).getAttribute('aria-current')).toBe('step');
};

const BOTAO = 'Ver a prova e o kit';

it('depois de emitir, o botão leva à Prova + kit', async () => {
  await irAoPasso4();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Emitir 1 certificado/ }));
  fireEvent.click(await screen.findByText(BOTAO));
  await naProva();
});

it('contrato guardado, sem resultados (retomada): o botão leva à Prova', async () => {
  await irAoPasso4();
  fireEvent.click(screen.getByText(BOTAO));
  await naProva();
});

it('só falhou: o botão aparece e leva à Prova', async () => {
  const { cadeiaMock } = await import('../../contracts/mock');
  const emitir = vi.spyOn(cadeiaMock, 'emitir').mockResolvedValue([{ membro: MEMBRO as never, status: 'falhou', erro: 'recusado' }]);
  await irAoPasso4();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Emitir 1 certificado/ }));
  await screen.findByText(/recusado/);
  fireEvent.click(screen.getByText(BOTAO));
  await naProva();
  emitir.mockRestore();
});

async function confirmarCids() {
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
}

it('trava de CIDs do passo 4 diz o destino real; o atalho do passo 3 segue em publicar', async () => {
  vi.spyOn(conferir, 'conferirCids').mockResolvedValue({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, liberaEmissao: false });
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/Continuar com o contrato/);
  fireEvent.click(screen.getByText(/Continuar com o contrato/));
  await confirmarCids();
  expect(screen.getByRole('button', { name: 'Continuar: emitir certificados' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continuar: publicar o contrato' })).toBeNull();
  cleanup();
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Já tenho os CIDs');
  fireEvent.click(screen.getByText('Já tenho os CIDs'));
  await confirmarCids();
  expect(screen.getByRole('button', { name: 'Continuar: publicar o contrato' })).toBeTruthy();
});

it('depois de publicar, o botão leva ao passo 4', async () => {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText('Já tenho os CIDs');
  fireEvent.click(screen.getByText('Já tenho os CIDs'));
  await confirmarCids();
  fireEvent.click(screen.getByRole('button', { name: 'Continuar: publicar o contrato' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
  fireEvent.click(await screen.findByRole('button', { name: /^Continuar: emitir com 0x/ }));
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
});

async function checarAtalho(reconhecido: boolean) {
  const { cadeiaMock } = await import('../../contracts/mock');
  const spy = vi.spyOn(cadeiaMock, 'checarContrato').mockResolvedValue({ ok: true, reconhecido });
  localStorage.setItem('espm.assistente.v1', JSON.stringify({ cidArte: CID, cidJson: CID }));
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  await screen.findByText(/Continuar com o contrato/); // conexão pronta
  fireEvent.click(screen.getByText('Já tenho contrato'));
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: CONTRATO } });
  fireEvent.click(screen.getByText('Checar contrato'));
  return spy;
}

it('"Já tenho contrato" não reconhecido: avisa, não segue sozinho; "Continuar mesmo assim" segue', async () => {
  const spy = await checarAtalho(false);
  expect((await screen.findByRole('alert')).textContent).toContain('Este contrato não é o de referência deste site');
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
  fireEvent.click(screen.getByText('Continuar mesmo assim'));
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  spy.mockRestore();
});

it('"Já tenho contrato" não reconhecido: trocar o endereço limpa o aviso', async () => {
  const spy = await checarAtalho(false);
  await screen.findByText('Continuar mesmo assim');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: MEMBRO } });
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
  spy.mockRestore();
});

it('"Já tenho contrato" reconhecido: vai direto, sem aviso', async () => {
  const spy = await checarAtalho(true);
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
  spy.mockRestore();
});

it('passo 2 tem Voltar, que leva ao passo 1', async () => {
  render(<Assistente />);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByText('Continuar: preparar o certificado'));
  expect(screen.getByText('Metadado', { selector: 'li' }).getAttribute('aria-current')).toBe('step');
  fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
  expect(screen.getByText('Conectar', { selector: 'li' }).getAttribute('aria-current')).toBe('step');
});
