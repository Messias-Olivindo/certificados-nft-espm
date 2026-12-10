import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import { PaginaPublica } from './PaginaPublica';

vi.mock('../../cadeia', async () => ({ cadeia: (await import('../../contracts/mock')).cadeiaMock }));

const C = '0x7a3F000000000000000000000000000000009c21';
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); REDE.gatewaysIpfs.length = 0; });

function abrir(url: string) {
  return render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/c/:contrato/:id" element={<PaginaPublica />} /></Routes></MemoryRouter>);
}
const meta = (m: unknown) => { REDE.gatewaysIpfs.push('https://gw.test/ipfs/'); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(m)))); };

it('link inválido: mensagem e nenhuma chamada', () => {
  const s = vi.spyOn(cadeia, 'lerToken');
  abrir('/c/0x123/1');
  expect(screen.getByText(/Link inválido/)).toBeTruthy();
  abrir(`/c/${C}/-1`);
  expect(s).not.toHaveBeenCalled();
});
it('token inexistente', async () => {
  vi.spyOn(cadeia, 'lerToken').mockResolvedValue(null);
  abrir(`/c/${C}/9`);
  expect(await screen.findByText(/não existe \(contrato 0x7a3F.*número 9\)/)).toBeTruthy();
});
it('HTML no metadado vira texto; imagem https não carrega', async () => {
  meta({ name: 'N', description: '<img src=x onerror=alert(1)>', image: 'https://evil.test/a.png' });
  const { container } = abrir(`/c/${C}/1`);
  expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy();
  await screen.findByAltText(/QR/i); // QR é assíncrono; espera antes de olhar as imagens
  expect(container.querySelector('img[src*="evil"]')).toBeNull();
  expect(container.querySelector('img.arte')).toBeNull();
  expect(screen.getByText('https://evil.test/a.png').closest('a')).toBeNull();
  expect(screen.getByText(/fora do IPFS/)).toBeTruthy();
});
it('image ipfs:// vira <img> pelo gateway; selo verde só depois de reconhecido', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  const { container } = abrir(`/c/${C}/1`);
  expect(screen.getByText('Carregando…')).toBeTruthy();
  await waitFor(() => expect(container.querySelector('img.arte')?.getAttribute('src')).toBe('https://gw.test/ipfs/bafyArte'));
  expect(await screen.findByText(/contrato de certificado reconhecido/)).toBeTruthy();
  expect(await screen.findByText('Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.')).toBeTruthy();
});
it('contrato não reconhecido: aviso amarelo, sem selo verde', async () => {
  meta({ name: 'N' });
  vi.spyOn(cadeia, 'reconhecido').mockResolvedValue(false);
  abrir(`/c/${C}/1`);
  expect(await screen.findByText(/não reconhecido por este site/)).toBeTruthy();
  expect(screen.queryByText(/✓ contrato/)).toBeNull();
  expect(screen.queryByText('Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.')).toBeNull();
});
it('embed: sem QR nem botões', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  abrir(`/c/${C}/1?embed=1`);
  await screen.findByText('N');
  expect(screen.queryByText('Copiar link')).toBeNull();
  expect(screen.queryByText('Copiar trecho')).toBeNull();
});
it('imagem tenta o próximo gateway quando um falha; todos falhando mostra aviso', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  REDE.gatewaysIpfs.push('https://gw2.test/ipfs/');
  const { container } = abrir(`/c/${C}/1`);
  await waitFor(() => expect(container.querySelector('img.arte')?.getAttribute('src')).toBe('https://gw.test/ipfs/bafyArte'));
  fireEvent.error(container.querySelector('img.arte')!);
  await waitFor(() => expect(container.querySelector('img.arte')?.getAttribute('src')).toBe('https://gw2.test/ipfs/bafyArte'));
  fireEvent.error(container.querySelector('img.arte')!);
  expect(await screen.findByText(/Não foi possível carregar a imagem/)).toBeTruthy();
  expect(container.querySelector('img.arte')).toBeNull();
  expect(screen.getByText('N')).toBeTruthy();
});
