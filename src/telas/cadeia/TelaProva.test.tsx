import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Endereco, TokenInfo } from '../../contracts/tipos';

const m = vi.hoisted(() => ({ listar: vi.fn(), sourcify: vi.fn() }));
vi.mock('../../cadeia', () => ({
  cadeia: {
    listarTokens: m.listar, verificarSourcify: m.sourcify,
    linkRemix: () => 'https://remix/x', linkExplorador: (a: string, t: string) => `https://x/${t}/${a}`,
  },
}));
import { TelaProva } from './TelaProva';

const C = ('0x' + '1'.repeat(40)) as Endereco;
const D = ('0x' + '2'.repeat(40)) as Endereco;
const tok = (id: bigint, reverteu: boolean): TokenInfo => ({ contrato: C, id, dono: D, tokenURI: 'ipfs://j', locked: true, trava: { reverteu, erro: reverteu ? 'Intransferivel' : undefined } });
const estado = { contrato: C, cidJson: 'bafyJ', cidArte: 'bafyA', conexao: { conta: D, chainId: 11155111, saldoWei: 0n }, resultados: [] };
afterEach(cleanup);

it('mostra trava, links seguros, kit e o Sourcify', async () => {
  m.listar.mockResolvedValue([tok(0n, true), tok(1n, false)]);
  m.sourcify.mockResolvedValue('ja-verificado');
  render(<TelaProva estado={estado} atualizar={vi.fn()} />);
  expect(await screen.findByText(/foi recusado \(Intransferivel\)/)).toBeTruthy();
  expect(screen.getByText('NÃO recusou', { selector: 'strong' })).toBeTruthy();
  const remix = screen.getByRole('link', { name: 'Abrir no Remix' });
  expect(remix.getAttribute('rel')).toBe('noopener noreferrer');
  expect(remix.getAttribute('target')).toBe('_blank');
  expect(screen.getByRole('link', { name: 'Levar para o seu sistema' }).getAttribute('href')).toBe(`/integracao?contrato=${C}&cid=bafyJ`);
  expect(screen.getAllByRole('link', { name: 'Página pública' })[1].getAttribute('href')).toBe(`/c/${C}/1`);
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toContain('4. Decisões: escrever à parte');
  fireEvent.click(screen.getByRole('button', { name: /Sourcify/ }));
  expect(await screen.findByText(/já estava verificado/)).toBeTruthy();
});
