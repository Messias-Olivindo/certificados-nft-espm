import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CidsPanel } from './CidsPanel';

vi.mock('../../metadata/verifyCids', () => ({
  verifyCids: vi.fn(async () => ({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, nome: null, liberaEmissao: false })),
}));

const ARTWORK_A = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const ARTWORK_B = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';
const JSON_CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

// A TelaMetadado (que hospedava o painel) saiu no T-08: o campo da arte mora aqui, como no módulo Emitir.
function Panel({ onLiberado: onReleased }: { onLiberado: (a: string, j: string, byCheckbox: boolean, name: string | null) => void }) {
  const [artwork, setArtwork] = useState(ARTWORK_A);
  return <CidsPanel cidArtwork={artwork} setCidArtwork={setArtwork} showFieldArtwork labelContinue="Continuar: emitir certificados" onReleased={onReleased} />;
}

async function verifyWithCheckbox() {
  const onReleased = vi.fn();
  render(<Panel onLiberado={onReleased} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  expect(screen.getByRole('button', { name: /Continuar/ })).toBeTruthy();
  return { onLiberado: onReleased };
}

it('trocar a arte depois de conferir apaga a conferência, desmarca a caixa e esconde Continuar', async () => {
  const { onLiberado: onReleased } = await verifyWithCheckbox();
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: ARTWORK_B } });
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(onReleased).not.toHaveBeenCalled();
  // voltar ao valor antigo não ressuscita a caixa marcada
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: ARTWORK_A } });
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('Continuar entrega o par conferido', async () => {
  const { onLiberado: onReleased } = await verifyWithCheckbox();
  fireEvent.click(screen.getByRole('button', { name: /Continuar/ }));
  expect(onReleased).toHaveBeenCalledWith(ARTWORK_A, JSON_CID, true, null); // true = liberado só pela caixa do celular (o site não conferiu)
});

it('item 5: conferência que libera sozinha chama onLiberado com porCaixa=false', async () => {
  const { verifyCids } = await import('../../metadata/verifyCids');
  vi.mocked(verifyCids).mockResolvedValueOnce({ json: 'ok', arte: 'ok', imageBate: true, nome: 'Equipe A', liberaEmissao: true });
  const onReleased = vi.fn();
  render(<Panel onLiberado={onReleased} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('button', { name: /Continuar/ }));
  expect(onReleased).toHaveBeenCalledWith(ARTWORK_A, JSON_CID, false, 'Equipe A'); // P1-1: o título lido segue para o Emitir mostrar
});

it('item 4: com imageBate=false não há caixa nem "Continuar" (o aviso manda colar o par certo)', async () => {
  const { verifyCids } = await import('../../metadata/verifyCids');
  vi.mocked(verifyCids).mockResolvedValueOnce({ json: 'ok', arte: 'ok', imageBate: false, nome: 'Equipe A', liberaEmissao: false });
  render(<Panel onLiberado={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  await screen.findByText(/O JSON aponta para outra arte: cole o par certo ou crie de novo/);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
});

it('item 4: o painel tem o botão "O que é um CID?" e ele abre o cartão', () => {
  render(<Panel onLiberado={vi.fn()} />);
  const button = screen.getByRole('button', { name: 'O que é um CID?' });
  expect(button.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('note').textContent).toMatch(/endereço de um arquivo guardado na internet/);
});

it('item 7: os botões do painel são do Botao e nenhum é principal (o principal da página é o de emitir)', async () => {
  const { container } = render(<Panel onLiberado={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  const buttons = [...container.querySelectorAll('button:not(.ui-ajuda-btn)')]; // o "?" da ajuda tem estilo próprio
  expect(buttons.length).toBe(2); // Conferir CIDs e Continuar
  expect(buttons.every((b) => b.classList.contains('botao') && !b.classList.contains('botao-principal'))).toBe(true);
});

// ---- F7v1 H1 ----
it('H1-1: o mesmo CID nos 2 campos é recusado antes de conferir: aviso, botão travado, 0 conferência, sem caixa e sem Continuar', async () => {
  const { verifyCids } = await import('../../metadata/verifyCids');
  vi.mocked(verifyCids).mockClear();
  render(<Panel onLiberado={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: ARTWORK_A } }); // o campo da arte já tem ARTE_A
  expect(screen.getByText(/Os dois códigos são iguais/)).toBeTruthy();
  const button = screen.getByText('Conferir CIDs') as HTMLButtonElement;
  expect(button.disabled).toBe(true);
  fireEvent.click(button);
  expect(verifyCids).not.toHaveBeenCalled();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } }); // par diferente: volta a conferir
  expect(screen.queryByText(/Os dois códigos são iguais/)).toBeNull();
  expect((screen.getByText('Conferir CIDs') as HTMLButtonElement).disabled).toBe(false);
});

// H1-3: a caixa e o Continuar por ela só existem com json 'bloqueado' (a rede não alcança os gateways)
it.each([
  { json: 'bloqueado', arte: 'bloqueado', caixa: true },
  { json: 'bloqueado', arte: 'ok', caixa: true },
  { json: 'falhou', arte: 'falhou', caixa: false },
  { json: 'falhou', arte: 'ok', caixa: false },
  { json: 'ok', arte: 'falhou', caixa: false },
] as const)('H1-3: json $json × arte $arte → caixa visível: $caixa', async ({ json, arte: artwork, caixa: checkbox }) => {
  const { verifyCids } = await import('../../metadata/verifyCids');
  vi.mocked(verifyCids).mockResolvedValueOnce({ json, arte: artwork, imageBate: json === 'ok' ? true : null, nome: null, liberaEmissao: false });
  render(<Panel onLiberado={vi.fn()} />);
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: JSON_CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  await screen.findByText(/A emissão fica travada/);
  expect(!!screen.queryByRole('checkbox')).toBe(checkbox);
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
  if (json === 'falhou') expect(screen.getByText(/Pode ser uma pasta, um código incompleto/)).toBeTruthy();
  if (json === 'ok' && artwork === 'falhou') expect(screen.getByText('A arte não abriu como imagem: confira o código da arte.')).toBeTruthy();
});

it('H1-4: com a rede bloqueada o rótulo da caixa diz o que conferir e traz o código da arte por extenso, com os 2 links', async () => {
  await verifyWithCheckbox();
  const label = screen.getByRole('checkbox').closest('label')!.textContent!;
  expect(label).toContain('lista de arquivos');
  expect(label).toContain(`image: ipfs://${ARTWORK_A}`);
  expect(document.body.textContent).toContain(ARTWORK_A);
  const links = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
  expect(links).toEqual([expect.stringContaining(ARTWORK_A), expect.stringContaining(JSON_CID)]);
});
