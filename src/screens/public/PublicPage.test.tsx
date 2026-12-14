import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { chain } from '../../chain';
import { NETWORK } from '../../chain/network';
import { PublicPage } from './PublicPage';
import { HEIGHT_EMBED, ARTWORK_EMBED_MAX, snippetIframe, urlCanonical } from './derive';

vi.mock('../../chain', async () => ({ chain: (await import('../../contracts/mock')).mockChain }));

const C = '0x7a3F000000000000000000000000000000009c21';
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); NETWORK.gatewaysIpfs.length = 0; });

function open(url: string) {
  return render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/c/:contrato/:id" element={<PublicPage />} /></Routes></MemoryRouter>);
}
const meta = (m: unknown) => { NETWORK.gatewaysIpfs.push('https://gw.test/ipfs/'); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(m)))); };

it('link inválido: mensagem e nenhuma chamada', () => {
  const s = vi.spyOn(chain, 'lerToken');
  open('/c/0x123/1');
  expect(screen.getByText(/Link inválido/)).toBeTruthy();
  open(`/c/${C}/-1`);
  expect(s).not.toHaveBeenCalled();
});
it('token inexistente', async () => {
  vi.spyOn(chain, 'lerToken').mockResolvedValue(null);
  open(`/c/${C}/9`);
  expect(await screen.findByText(/não existe \(contrato 0x7a3F.*número 9\)/)).toBeTruthy();
});
it('HTML no metadado vira texto; imagem https não carrega', async () => {
  meta({ name: 'N', description: '<img src=x onerror=alert(1)>', image: 'https://evil.test/a.png' });
  const { container } = open(`/c/${C}/1`);
  expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy();
  await screen.findByAltText(/QR/i); // QR é assíncrono; espera antes de olhar as imagens
  expect(container.querySelector('img[src*="evil"]')).toBeNull();
  expect(container.querySelector('img.arte')).toBeNull();
  expect(screen.getByText('https://evil.test/a.png').closest('a')).toBeNull();
  expect(screen.getByText(/fora do IPFS/)).toBeTruthy();
});
it('image ipfs:// vira <img> pelo gateway; selo verde só depois de reconhecido', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  const { container } = open(`/c/${C}/1`);
  expect(screen.getByText('Carregando…')).toBeTruthy();
  await waitFor(() => expect(container.querySelector('img.arte')?.getAttribute('src')).toBe('https://gw.test/ipfs/bafyArte'));
  expect(await screen.findByText(/contrato de certificado reconhecido/)).toBeTruthy();
  expect(await screen.findByText('Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.')).toBeTruthy();
});
it('contrato não reconhecido: aviso amarelo, sem selo verde', async () => {
  meta({ name: 'N' });
  vi.spyOn(chain, 'reconhecido').mockResolvedValue(false);
  open(`/c/${C}/1`);
  expect(await screen.findByText(/não reconhecido por este site/)).toBeTruthy();
  expect(screen.queryByText(/✓ contrato/)).toBeNull();
  expect(screen.queryByText('Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.')).toBeNull();
});
it('selo amarelo: "Ver no Etherscan" usa a classe de alvo de 44 px (min-height em ui.css), não link em linha de 18 px', async () => {
  meta({ name: 'N' });
  vi.spyOn(chain, 'reconhecido').mockResolvedValue(false);
  open(`/c/${C}/1`);
  const link = await screen.findByRole('link', { name: 'Ver no Etherscan' });
  expect(link.classList.contains('botao')).toBe(true);
  expect(/\.botao[^{]*\{[^}]*min-height:\s*44px/.test(readFileSync('src/ui/ui.css', 'utf8'))).toBe(true);
});
it('embed: sem QR nem botões', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  open(`/c/${C}/1?embed=1`);
  await screen.findByText('N');
  expect(screen.queryByText('Copiar link')).toBeNull();
  expect(screen.queryByText('Copiar trecho')).toBeNull();
});
it('imagem tenta o próximo gateway quando um falha; todos falhando mostra aviso', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  NETWORK.gatewaysIpfs.push('https://gw2.test/ipfs/');
  const { container } = open(`/c/${C}/1`);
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
const PHRASE = 'Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.';
const DIR = 'src/screens/public/';
const fonts = () => readdirSync(DIR).filter(f => /\.(tsx?|css)$/.test(f) && !f.includes('.test.')).map(f => [f, readFileSync(DIR + f, 'utf8')] as const);

it('0 chamadas à carteira em /c/* e no embed', async () => {
  const request = vi.fn(); const on = vi.fn(); const addListener = vi.fn();
  vi.stubGlobal('ethereum', { request, on, addListener });
  (window as unknown as { ethereum: unknown }).ethereum = { request, on, addListener };
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  open(`/c/${C}/1`);
  await screen.findByText(/contrato de certificado reconhecido/);
  cleanup();
  open(`/c/${C}/1?embed=1`);
  await screen.findByText(/contrato de certificado reconhecido/);
  expect(request).not.toHaveBeenCalled(); expect(on).not.toHaveBeenCalled(); expect(addListener).not.toHaveBeenCalled();
  delete (window as unknown as { ethereum?: unknown }).ethereum;
});
it('fontes da página não citam sessão, ethereum, window.top/parent, innerHTML', () => {
  for (const [f, t] of fonts().filter(([f]) => f.endsWith('.ts') || f.endsWith('.tsx'))) {
    for (const forbidden of ['sessao/', 'ethereum', 'window.top', 'window.parent', 'dangerouslySetInnerHTML', 'innerHTML']) {
      expect(t.includes(forbidden), `${f} contém ${forbidden}`).toBe(false);
    }
  }
  const integration = readFileSync('src/screens/integration/Integration.tsx', 'utf8');
  expect(integration.includes('dangerouslySetInnerHTML') || integration.includes('innerHTML')).toBe(false);
});
it('frase do selo literal e fora de <small>; nenhum <small> no embed nem na página', async () => {
  meta({ name: 'N' });
  const { container } = open(`/c/${C}/1`);
  const p = await screen.findByText(PHRASE);
  expect(p.tagName).toBe('P');
  expect(container.querySelector('small')).toBeNull();
});
it('CSS da página: nenhum font-size abaixo de 16 px', () => {
  for (const [f, t] of fonts().filter(([f]) => f.endsWith('.css'))) {
    for (const m of t.matchAll(/font-size:\s*([\d.]+)(px|rem|em)?/g)) {
      const px = m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16;
      expect(px === 0 || px >= 16, `${f}: ${m[0]}`).toBe(true);
    }
  }
});
it('arte: só <img> com no-referrer; nada de object/embed/iframe/svg/script; texto escapado', async () => {
  const xss = '<script>alert(1)</script>';
  meta({ name: xss, description: xss, image: 'ipfs://bafyArte', attributes: [{ trait_type: xss, value: xss }] });
  const { container } = open(`/c/${C}/1`);
  await screen.findByAltText(/QR/i);
  const artwork = container.querySelector('img.arte')!;
  expect(artwork.getAttribute('src')).toBe('https://gw.test/ipfs/bafyArte');
  expect(artwork.getAttribute('referrerpolicy')).toBe('no-referrer');
  expect(container.querySelector('object, embed, iframe, svg')).toBeNull();
  expect(container.querySelector('script')).toBeNull();
  expect(screen.getAllByText(xss).length).toBeGreaterThan(0);
  expect(container.querySelector('img.qr')!.getAttribute('src')!.startsWith('data:')).toBe(true);
});
it('embed: título, arte e selo, sem QR, botões, descrição nem atributos; dono abreviado', async () => {
  meta({ name: 'N', description: 'DESCRICAO', image: 'ipfs://bafyArte', attributes: [{ trait_type: 'a', value: 'b' }] });
  const { container } = open(`/c/${C}/1?embed=1`);
  await screen.findByText(/contrato de certificado reconhecido/);
  expect(screen.getByText('N')).toBeTruthy();
  expect(container.querySelector('img.arte')).toBeTruthy();
  expect(container.querySelector('img.qr, button, dl')).toBeNull();
  expect(screen.queryByText('DESCRICAO')).toBeNull();
  expect(container.querySelector('main.pagina.embed')).toBeTruthy();
});

// ---- T-11 volta 1: cópia que falha não pode dizer "copiado!" ----
async function openShare() {
  meta({ name: 'N' });
  const r = open(`/c/${C}/1`);
  await screen.findByAltText(/QR/i);
  return r;
}
const clip = (w: () => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(w) }, configurable: true });
const SNIPPET = snippetIframe(C, '1');

it('cópia falha (clipboard rejeita e execCommand false): sem "copiado!", aviso e textarea com o trecho', async () => {
  clip(() => Promise.reject(new Error('negado')));
  document.execCommand = vi.fn().mockReturnValue(false);
  await openShare();
  fireEvent.click(screen.getByText('Copiar trecho'));
  const ta = await screen.findByLabelText('Texto para copiar: Copiar trecho') as HTMLTextAreaElement;
  expect(screen.queryByText('copiado!')).toBeNull();
  expect(screen.getByText(/Não consegui copiar\. Selecione o texto abaixo/)).toBeTruthy();
  expect(ta.value).toBe(SNIPPET);
  expect(ta.value).toContain('?embed=1');
  expect(ta.readOnly).toBe(true);
  expect(document.activeElement).toBe(ta);
});
it('cópia falha com execCommand lançando: mesmo aviso, no link também', async () => {
  clip(() => Promise.reject(new Error('negado')));
  document.execCommand = vi.fn(() => { throw new Error('x'); });
  await openShare();
  fireEvent.click(screen.getByText('Copiar link'));
  const ta = await screen.findByLabelText('Texto para copiar: Copiar link') as HTMLTextAreaElement;
  expect(ta.value).toBe(urlCanonical(C, '1'));
  expect(screen.queryByText('copiado!')).toBeNull();
});
it('execCommand true: "copiado!" e sem aviso; tentar de novo e funcionar tira o aviso', async () => {
  clip(() => Promise.reject(new Error('negado')));
  document.execCommand = vi.fn().mockReturnValue(true);
  await openShare();
  fireEvent.click(screen.getByText('Copiar trecho'));
  await screen.findByText('copiado!');
  expect(screen.queryByText(/Não consegui copiar/)).toBeNull();
  cleanup();
  document.execCommand = vi.fn().mockReturnValue(false);
  await openShare();
  fireEvent.click(screen.getByText('Copiar trecho'));
  await screen.findByLabelText('Texto para copiar: Copiar trecho');
  document.execCommand = vi.fn().mockReturnValue(true);
  fireEvent.click(screen.getByText('Copiar trecho'));
  await screen.findByText('copiado!');
  expect(screen.queryByLabelText('Texto para copiar: Copiar trecho')).toBeNull();
  expect(screen.queryByText(/Não consegui copiar/)).toBeNull();
});

it('embed: a arte tem altura máxima; fora do embed não; trecho usa ALTURA_EMBED; selo igual nos dois', async () => {
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  const { container } = open(`/c/${C}/1?embed=1`);
  const badgeEmbed = (await screen.findByText(PHRASE)).textContent;
  await waitFor(() => expect(container.querySelector('img.arte')).toBeTruthy());
  expect((container.querySelector('img.arte') as HTMLImageElement).style.maxHeight).toBe(`${ARTWORK_EMBED_MAX}px`);
  cleanup();
  meta({ name: 'N', image: 'ipfs://bafyArte' });
  const outside = open(`/c/${C}/1`);
  const badgeOutside = (await screen.findByText(PHRASE)).textContent;
  await waitFor(() => expect(outside.container.querySelector('img.arte')).toBeTruthy());
  expect((outside.container.querySelector('img.arte') as HTMLImageElement).style.maxHeight).toBe('');
  expect(badgeEmbed).toBe(badgeOutside);
  expect(badgeEmbed).toBe(PHRASE);
  expect(snippetIframe(C, '1')).toContain(`width="420" height="${HEIGHT_EMBED}"`);
  expect(HEIGHT_EMBED).toBeLessThanOrEqual(560);
});
