import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Assistente } from './Assistente';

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

it('depois de emitir, o botão leva à Prova + kit', async () => {
  await irAoPasso4();
  expect(screen.queryByText('Ver a prova e o kit')).toBeNull();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Emitir 1 certificado/ }));
  fireEvent.click(await screen.findByText('Ver a prova e o kit'));
  await naProva();
});

it('recarregou a página (contrato guardado, sem resultados): "Já emiti antes" leva à Prova', async () => {
  await irAoPasso4();
  fireEvent.click(screen.getByText('Já emiti antes: ver a prova e o kit'));
  await naProva();
});

it('só falhou: nenhum botão para a Prova', async () => {
  const { cadeiaMock } = await import('../../contracts/mock');
  const emitir = vi.spyOn(cadeiaMock, 'emitir').mockResolvedValue([{ membro: MEMBRO as never, status: 'falhou', erro: 'recusado' }]);
  await irAoPasso4();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Emitir 1 certificado/ }));
  await screen.findByText(/recusado/);
  expect(screen.queryByText('Ver a prova e o kit')).toBeNull();
  expect(screen.queryByText(/Já emiti antes/)).toBeNull();
  emitir.mockRestore();
});
