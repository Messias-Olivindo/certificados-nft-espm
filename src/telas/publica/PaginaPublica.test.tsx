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

// ---- T-11: carteira, selo, embed, arte, 16 px ----
import { readFileSync, readdirSync } from 'node:fs';
const FRASE = 'Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.';
const DIR = 'src/telas/publica/';
const fontes = () => readdirSync(DIR).filter(f => /\.(tsx?|css)$/.test(f) && !f.includes('.test.')).map(f => [f, readFileSync(DIR + f, 'utf8')] as const);

it('0 chamadas à carteira em /c/* e no embed', async () => {
  const request = vi.fn(); const on = vi.fn(); const addListener = vi.fn();
  vi.stubGlobal('ethereum', { request, on, addListener });
  (window as unknown as { ethereum: unknown }).ethereum = { request, on, addListener };
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  abrir(`/c/${C}/1`);
  await screen.findByText(/contrato de certificado reconhecido/);
  cleanup();
  abrir(`/c/${C}/1?embed=1`);
  await screen.findByText(/contrato de certificado reconhecido/);
  expect(request).not.toHaveBeenCalled(); expect(on).not.toHaveBeenCalled(); expect(addListener).not.toHaveBeenCalled();
  delete (window as unknown as { ethereum?: unknown }).ethereum;
});
it('fontes da página não citam sessão, ethereum, window.top/parent, innerHTML', () => {
  for (const [f, t] of fontes().filter(([f]) => f.endsWith('.ts') || f.endsWith('.tsx'))) {
    for (const proibido of ['sessao/', 'ethereum', 'window.top', 'window.parent', 'dangerouslySetInnerHTML', 'innerHTML']) {
      expect(t.includes(proibido), `${f} contém ${proibido}`).toBe(false);
    }
  }
  const integ = readFileSync('src/telas/integracao/Integracao.tsx', 'utf8');
  expect(integ.includes('dangerouslySetInnerHTML') || integ.includes('innerHTML')).toBe(false);
});
it('frase do selo literal e fora de <small>; nenhum <small> no embed nem na página', async () => {
  meta({ name: 'N' });
  const { container } = abrir(`/c/${C}/1`);
  const p = await screen.findByText(FRASE);
  expect(p.tagName).toBe('P');
  expect(container.querySelector('small')).toBeNull();
});
it('CSS da página: nenhum font-size abaixo de 16 px', () => {
  for (const [f, t] of fontes().filter(([f]) => f.endsWith('.css'))) {
    for (const m of t.matchAll(/font-size:\s*([\d.]+)(px|rem|em)?/g)) {
      const px = m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16;
      expect(px === 0 || px >= 16, `${f}: ${m[0]}`).toBe(true);
    }
  }
});
it('arte: só <img> com no-referrer; nada de object/embed/iframe/svg/script; texto escapado', async () => {
  const xss = '<script>alert(1)</script>';
  meta({ name: xss, description: xss, image: 'ipfs://bafyArte', attributes: [{ trait_type: xss, value: xss }] });
  const { container } = abrir(`/c/${C}/1`);
  await screen.findByAltText(/QR/i);
  const arte = container.querySelector('img.arte')!;
  expect(arte.getAttribute('src')).toBe('https://gw.test/ipfs/bafyArte');
  expect(arte.getAttribute('referrerpolicy')).toBe('no-referrer');
  expect(container.querySelector('object, embed, iframe, svg')).toBeNull();
  expect(container.querySelector('script')).toBeNull();
  expect(screen.getAllByText(xss).length).toBeGreaterThan(0);
  expect(container.querySelector('img.qr')!.getAttribute('src')!.startsWith('data:')).toBe(true);
});
it('embed: título, arte e selo, sem QR, botões, descrição nem atributos; dono abreviado', async () => {
  meta({ name: 'N', description: 'DESCRICAO', image: 'ipfs://bafyArte', attributes: [{ trait_type: 'a', value: 'b' }] });
  const { container } = abrir(`/c/${C}/1?embed=1`);
  await screen.findByText(/contrato de certificado reconhecido/);
  expect(screen.getByText('N')).toBeTruthy();
  expect(container.querySelector('img.arte')).toBeTruthy();
  expect(container.querySelector('img.qr, button, dl')).toBeNull();
  expect(screen.queryByText('DESCRICAO')).toBeNull();
  expect(container.querySelector('main.pagina.embed')).toBeTruthy();
});
