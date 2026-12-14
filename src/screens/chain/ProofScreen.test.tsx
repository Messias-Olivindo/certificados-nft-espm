import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { Address, TokenInfo } from '../../contracts/types';

const m = vi.hoisted(() => ({ listar: vi.fn(), sourcify: vi.fn() }));
vi.mock('../../chain', () => ({
  chain: {
    listarTokens: m.listar, verificarSourcify: m.sourcify,
    linkRemix: () => 'https://remix/x', linkExplorador: (a: string, t: string) => `https://x/${t}/${a}`,
  },
}));
import { ProofScreen } from './ProofScreen';

const C = ('0x' + '1'.repeat(40)) as Address;
const D = ('0x' + '2'.repeat(40)) as Address;
const tok = (id: bigint, reverted: boolean): TokenInfo => ({ contrato: C, id, dono: D, tokenURI: 'ipfs://j', locked: true, trava: { reverteu: reverted, erro: reverted ? 'Intransferivel' : undefined } });
const state = { contrato: C, cidJson: 'bafyJ', cidArte: 'bafyA', conexao: { conta: D, chainId: 11155111, saldoWei: 0n }, resultados: [] };
afterEach(cleanup);

it('mostra trava, links seguros, kit e o Sourcify', async () => {
  m.listar.mockResolvedValue([tok(0n, true), tok(1n, false)]);
  m.sourcify.mockResolvedValue('ja-verificado');
  render(<MemoryRouter><ProofScreen state={state} update={vi.fn()} /></MemoryRouter>);
  expect(await screen.findByText(/foi recusado \(Intransferivel\)/)).toBeTruthy();
  expect(screen.getByText('NÃO recusou', { selector: 'strong' })).toBeTruthy();
  const remix = screen.getByRole('link', { name: 'Abrir no Remix' });
  expect(remix.getAttribute('rel')).toBe('noopener noreferrer');
  expect(remix.getAttribute('target')).toBe('_blank');
  expect(screen.getByRole('link', { name: 'Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${C}&cid=bafyJ`);
  expect(screen.queryByRole('link', { name: 'Levar para o seu sistema' })).toBeNull();
  expect(screen.getAllByRole('link', { name: 'Página pública' })[1].getAttribute('href')).toBe(`/c/${C}/1`);
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toContain('4. Decisões: escrever à parte');
  fireEvent.click(screen.getByRole('button', { name: /Sourcify/ }));
  expect(await screen.findByText(/já estava verificado/)).toBeTruthy();
});

it('item 7: a prova tem /c/<contrato>/<id> para cada token e /integracao com o contrato e o código do JSON, por Link', async () => {
  m.listar.mockResolvedValue([tok(0n, true), tok(1n, true)]);
  render(<MemoryRouter><ProofScreen state={state} update={vi.fn()} /></MemoryRouter>);
  await screen.findAllByText(/foi recusado/);
  const publicLinks = screen.getAllByRole('link', { name: 'Página pública' });
  expect(publicLinks.map((a) => a.getAttribute('href'))).toEqual([`/c/${C}/0`, `/c/${C}/1`]);
  const carry = screen.getByRole('link', { name: 'Mostrar no seu site' });
  expect(carry.getAttribute('href')).toBe(`/integracao?contrato=${C}&cid=bafyJ`);
  // nenhum desses é <a href> cru: o Link do react-router não recarrega a página
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  publicLinks[0].dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});

it('item 7: 1 botão principal ("Copiar o kit de entrega"); "Verificar código no Sourcify" é secundário', async () => {
  m.listar.mockResolvedValue([tok(0n, true)]);
  const { container } = render(<MemoryRouter><ProofScreen state={state} update={vi.fn()} /></MemoryRouter>);
  await screen.findByRole('textbox', { name: /kit de entrega/i });
  expect(container.querySelectorAll('.botao-principal')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Copiar o kit de entrega' }).className).toContain('botao-principal');
  expect(screen.getByRole('button', { name: /Sourcify/ }).className).not.toContain('botao-principal');
  expect([...container.querySelectorAll('button')].every((b) => b.classList.contains('botao'))).toBe(true);
});

it('item 7: erro ao ler os certificados manda conferir a internet e tem "Tentar de novo" secundário', async () => {
  m.listar.mockRejectedValueOnce(new Error('rpc')).mockResolvedValue([tok(0n, true)]);
  render(<MemoryRouter><ProofScreen state={state} update={vi.fn()} /></MemoryRouter>);
  const notice = (await screen.findByText(/Não consegui ler os certificados agora/)).closest('[role=alert]')!;
  expect(notice.textContent).toMatch(/Próximo passo: confira a sua internet/);
  fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(await screen.findByText(/foi recusado/)).toBeTruthy();
});

it('alvos de toque: os links soltos usam .cadeia-link, que tem min-height: 44px no CSS', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/screens/chain/chain.css'), 'utf8');
  expect(css.split('\n').find((l) => l.startsWith('.cadeia-link {'))).toMatch(/min-height:\s*44px/);
});
