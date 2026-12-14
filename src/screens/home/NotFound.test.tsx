import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { NotFound } from './NotFound';

afterEach(cleanup);

// F7v1 D1-1: /c/* pode estar embutida em outro site (sem DENY). O "Voltar ao início" tem de ser navegação de DOCUMENTO:
// com navegação dentro do app, o início inteiro rodaria dentro do quadro de quem embutiu.
it('D1-1: clicar em "Voltar ao início" não é interceptado pelo roteador (defaultPrevented = false): o navegador carrega "/"', () => {
  render(<MemoryRouter initialEntries={['/c/x']}><NotFound /></MemoryRouter>);
  const link = screen.getByRole('link', { name: 'Voltar ao início' });
  expect(link.getAttribute('href')).toBe('/');
  const clique = createEvent.click(link, { button: 0 });
  fireEvent(link, clique);
  expect(clique.defaultPrevented).toBe(false);
});

it('D1-1: nenhum <Link> da página pública nem da NaoEncontrada navega dentro do app sem reloadDocument', () => {
  for (const f of ['src/screens/home/NotFound.tsx', 'src/screens/public/PublicPage.tsx']) {
    const links = readFileSync(f, 'utf8').match(/<Link\b[^>]*>/g) ?? [];
    for (const l of links) expect(l, f).toContain('reloadDocument');
  }
});
