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
function Painel({ onLiberado }: { onLiberado: (a: string, j: string) => void }) {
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
  expect(onLiberado).toHaveBeenCalledWith(ARTE_A, JSON_CID);
});
