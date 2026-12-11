import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PainelCids } from './PainelCids';

vi.mock('../../metadado/conferirCids', () => ({
  conferirCids: vi.fn(async () => ({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, liberaEmissao: false })),
}));

const ARTE_A = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const ARTE_B = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';
const JSON_CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

// A TelaMetadado (que hospedava o painel) saiu no T-08: o campo da arte mora aqui, como no módulo Emitir.
function Painel({ onLiberado }: { onLiberado: (a: string, j: string, porCaixa: boolean) => void }) {
  const [arte, setArte] = useState(ARTE_A);
  return <PainelCids cidArte={arte} setCidArte={setArte} mostrarCampoArte rotuloContinuar="Continuar: emitir certificados" onLiberado={onLiberado} />;
}

async function conferirComCaixa() {
  const onLiberado = vi.fn();
  render(<Painel onLiberado={onLiberado} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  expect(screen.getByRole('button', { name: /Continuar/ })).toBeTruthy();
  return { onLiberado };
}

it('trocar a arte depois de conferir apaga a conferência, desmarca a caixa e esconde Continuar', async () => {
  const { onLiberado } = await conferirComCaixa();
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: ARTE_B } });
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(onLiberado).not.toHaveBeenCalled();
  // voltar ao valor antigo não ressuscita a caixa marcada
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: ARTE_A } });
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('Continuar entrega o par conferido', async () => {
  const { onLiberado } = await conferirComCaixa();
  fireEvent.click(screen.getByRole('button', { name: /Continuar/ }));
  expect(onLiberado).toHaveBeenCalledWith(ARTE_A, JSON_CID, true); // true = liberado só pela caixa do celular (o site não conferiu)
});

it('item 5: conferência que libera sozinha chama onLiberado com porCaixa=false', async () => {
  const { conferirCids } = await import('../../metadado/conferirCids');
  vi.mocked(conferirCids).mockResolvedValueOnce({ json: 'ok', arte: 'ok', imageBate: true, liberaEmissao: true });
  const onLiberado = vi.fn();
  render(<Painel onLiberado={onLiberado} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('button', { name: /Continuar/ }));
  expect(onLiberado).toHaveBeenCalledWith(ARTE_A, JSON_CID, false);
});

it('item 4: com imageBate=false não há caixa nem "Continuar" (o aviso manda colar o par certo)', async () => {
  const { conferirCids } = await import('../../metadado/conferirCids');
  vi.mocked(conferirCids).mockResolvedValueOnce({ json: 'ok', arte: 'ok', imageBate: false, liberaEmissao: false });
  render(<Painel onLiberado={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  await screen.findByText(/O JSON aponta para outra arte: cole o par certo ou crie de novo/);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
});

it('item 4: o painel tem o "o que é isso? (CID)" e ele abre o texto', () => {
  render(<Painel onLiberado={vi.fn()} />);
  const resumo = screen.getByText(/o que é isso\?/);
  expect(resumo.textContent).toContain('(CID)');
  fireEvent.click(resumo);
  expect((resumo.closest('details') as HTMLDetailsElement).open).toBe(true);
  expect(screen.getByText(/endereço de um arquivo guardado na internet/)).toBeTruthy();
});

it('item 7: os botões do painel são do Botao e nenhum é principal (o principal da página é o de emitir)', async () => {
  const { container } = render(<Painel onLiberado={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  const botoes = [...container.querySelectorAll('button')];
  expect(botoes.length).toBe(2); // Conferir CIDs e Continuar
  expect(botoes.every((b) => b.classList.contains('botao') && !b.classList.contains('botao-principal'))).toBe(true);
});
