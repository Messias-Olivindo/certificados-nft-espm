import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TelaMetadado } from './TelaMetadado';

vi.mock('../../metadado/conferirCids', () => ({
  conferirCids: vi.fn(async () => ({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, liberaEmissao: false })),
}));

const ARTE_A = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const ARTE_B = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';
const JSON_CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

async function conferirComCaixa() {
  const atualizar = vi.fn();
  const onLiberado = vi.fn();
  render(<TelaMetadado estado={{ resultados: [], cidArte: ARTE_A }} atualizar={atualizar} onLiberado={onLiberado} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  expect(screen.getByRole('button', { name: /Continuar/ })).toBeTruthy();
  return { atualizar, onLiberado };
}

it('trocar a arte depois de conferir apaga a conferência, desmarca a caixa e esconde Continuar', async () => {
  const { atualizar } = await conferirComCaixa();
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: ARTE_B } });
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(atualizar).not.toHaveBeenCalledWith(expect.objectContaining({ cidArte: ARTE_B }));
  // voltar ao valor antigo não ressuscita a caixa marcada
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: ARTE_A } });
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('Continuar entrega o par conferido', async () => {
  const { atualizar, onLiberado } = await conferirComCaixa();
  fireEvent.click(screen.getByRole('button', { name: /Continuar/ }));
  expect(atualizar).toHaveBeenCalledWith({ cidArte: ARTE_A, cidJson: JSON_CID });
  expect(onLiberado).toHaveBeenCalled();
});
