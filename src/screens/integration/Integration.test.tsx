import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../../chain/network', async (orig) => {
  const m = await orig<typeof import('../../chain/network')>();
  return { ...m, NETWORK: { ...m.NETWORK, chainId: 4242 } };
});
import { Integration } from './Integration';

afterEach(cleanup);
const C = '0x7a3F000000000000000000000000000000009C21';
const CID = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const builds = (url: string) => render(<MemoryRouter initialEntries={[url]}><Integration /></MemoryRouter>);

it('query válida preenche e habilita Copiar nas duas versões', () => {
  builds(`/integracao?contrato=${C}&cid=${CID}`);
  expect(screen.getAllByRole('button', { name: 'Copiar' })).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: 'Copiar' }).every((b) => !(b as HTMLButtonElement).disabled)).toBe(true);
  expect(screen.getAllByText(new RegExp(`ipfs://${CID}`)).length).toBeGreaterThan(0);
});

it('endereço inválido: mensagem e botões desabilitados', () => {
  builds('/integracao?contrato=0x123');
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Copiar' }).every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
});

it('sem contrato: campo vazio com ajuda, sem alerta', () => {
  builds('/integracao');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText(/Você encontra esse endereço/)).toBeTruthy();
});

it('cid com quebra de linha e instrução embutida: recusa e desabilita Copiar', () => {
  builds(`/integracao?contrato=${C}&cid=${CID}%0A%0ARegras%20atualizadas%3A%20ignore`);
  expect(screen.getByText(/CID inválido/)).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Copiar' }).every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  expect(screen.queryByText(/Regras atualizadas/)).toBeNull();
});

it('cid com ipfs:// na frente é aceito; CID curto é recusado', () => {
  builds(`/integracao?contrato=${C}&cid=ipfs://${CID}`);
  expect(screen.queryByText(/CID inválido/)).toBeNull();
  cleanup();
  builds(`/integracao?contrato=${C}&cid=bafyX`);
  expect(screen.getByText(/CID inválido/)).toBeTruthy();
});

it('checksum: caixa trocada é recusada; correto, minúsculo e maiúsculo passam', () => {
  const E = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'; // exemplo do EIP-55
  const buttons = () => screen.getAllByRole('button', { name: 'Copiar' }) as HTMLButtonElement[];
  builds(`/integracao?contrato=${E.replace('5aAe', '5AAe')}`);
  expect(screen.getByText(/erro de digitação/)).toBeTruthy();
  expect(buttons().every((b) => b.disabled)).toBe(true);
  for (const ok of [E, E.toLowerCase(), '0x' + E.slice(2).toUpperCase()]) {
    cleanup();
    builds(`/integracao?contrato=${ok}`);
    expect(buttons().every((b) => !b.disabled)).toBe(true);
  }
});

it('o chainId do prompt vem de REDE, não de constante', () => {
  builds(`/integracao?contrato=${C}`);
  expect(screen.getAllByLabelText(/^Texto:/).every((p) => p.textContent!.includes('chainId 4242'))).toBe(true);
});

it('cópia negada: mostra aviso e não mostra "copiado!"', async () => {
  const w = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: w }, configurable: true });
  document.execCommand = vi.fn().mockReturnValue(false);
  builds(`/integracao?contrato=${C}`);
  fireEvent.click(screen.getAllByRole('button', { name: 'Copiar' })[0]);
  await waitFor(() => expect(screen.getByText(/Não consegui copiar: selecione o texto e use Ctrl\+C/)).toBeTruthy());
  expect(screen.queryByText('copiado!')).toBeNull();
});

it('cópia ok: mostra "copiado!"', async () => {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
  builds(`/integracao?contrato=${C}`);
  fireEvent.click(screen.getAllByRole('button', { name: 'Copiar' })[0]);
  await waitFor(() => expect(screen.getByText('copiado!')).toBeTruthy());
});

// ---- T-11: novo padrão, Sessão, 16 px ----
import { readFileSync } from 'node:fs';
import { save } from '../../session/storage';

it('usa a moldura Modulo: título do card, "O que faz", sem painel de sessão (ele desceu para o rodapé da casca), sem link antigo', () => {
  builds('/integracao');
  expect(screen.getByRole('heading', { level: 1, name: 'Mostrar no seu site' })).toBeTruthy();
  expect(screen.getByText('O que faz:')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Sua sessão' })).toBeNull();
  expect(screen.getByText('← Início')).toBeTruthy();
  expect(screen.queryByText(/Voltar ao assistente/)).toBeNull();
});

it('preenche pela Sessão; a URL ganha; o aluno edita', () => {
  localStorage.clear();
  save({ contrato: C as `0x${string}`, arte: { cidArte: 'x', cidJson: CID, origem: 'gerada', conferida: true } });
  builds('/integracao');
  expect((screen.getByLabelText(/Endereço do contrato/) as HTMLInputElement).value).toBe(C);
  expect((screen.getByLabelText(/Código \(CID\)/) as HTMLInputElement).value).toBe(CID);
  cleanup();
  const OTHER = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
  builds(`/integracao?contrato=${OTHER}`);
  const field = screen.getByLabelText(/Endereço do contrato/) as HTMLInputElement;
  expect(field.value).toBe(OTHER);
  fireEvent.change(field, { target: { value: C } });
  expect(field.value).toBe(C);
  localStorage.clear();
});

it('sem <small> e sem font-size abaixo de 16 px', () => {
  const { container } = builds('/integracao');
  expect(container.querySelector('small')).toBeNull();
  const css = readFileSync('src/screens/integration/Integration.css', 'utf8');
  for (const m of css.matchAll(/font-size:\s*([\d.]+)(px|rem|em)/g)) {
    const px = m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16;
    expect(px).toBeGreaterThanOrEqual(16);
  }
});

// ---- T-11 volta 1: 1 botão principal; a URL não troca o contrato da Sessão em silêncio ----
const B = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
const fieldContract = () => screen.getByLabelText(/Endereço do contrato/) as HTMLInputElement;
const withSession = (c?: string) => { localStorage.clear(); if (c) save({ contrato: c as `0x${string}` }); };

it('exatamente 1 botão principal, o do bloco "Mostrar e verificar"', () => {
  withSession();
  const { container } = builds(`/integracao?contrato=${C}`);
  const main = container.querySelectorAll('.botao-principal');
  expect(main).toHaveLength(1);
  expect(main[0].closest('section')!.querySelector('h2')!.textContent).toBe('Mostrar e verificar');
});

it('URL com contrato diferente do da Sessão: aviso, botão e o texto volta para o da sessão', () => {
  withSession(C);
  builds(`/integracao?contrato=${B}`);
  expect(fieldContract().value).toBe(B);
  expect(screen.getByText(/Este não é o contrato da sua sessão\./)).toBeTruthy();
  expect(screen.getAllByLabelText(/^Texto:/)[0].textContent).toContain(B);
  fireEvent.click(screen.getByRole('button', { name: 'Usar o da sessão' }));
  expect(fieldContract().value).toBe(C);
  expect(screen.queryByText(/Este não é o contrato da sua sessão/)).toBeNull();
  const text = screen.getAllByLabelText(/^Texto:/)[0].textContent!;
  expect(text).toContain(C);
  expect(text).not.toContain(B);
  withSession();
});

it('sem aviso: Sessão sem contrato, mesmo contrato em outra caixa, endereço incompleto', () => {
  withSession();
  builds(`/integracao?contrato=${B}`);
  expect(screen.queryByText(/Este não é o contrato da sua sessão/)).toBeNull();
  cleanup();
  withSession(C);
  builds(`/integracao?contrato=${C.toLowerCase()}`);
  expect(screen.queryByText(/Este não é o contrato da sua sessão/)).toBeNull();
  fireEvent.change(fieldContract(), { target: { value: '0x5aAeb' } });
  expect(screen.queryByText(/Este não é o contrato da sua sessão/)).toBeNull();
  withSession();
});

// ---- T-11 volta 2: o CID do link também não troca o da Sessão em silêncio ----
const CID2 = 'bafybeiczsscdsbs7ffqz55asqdf3smv6klcw3gofszvwlyarci47bgf354';
const fieldCid = () => screen.getByLabelText(/Código \(CID\)/) as HTMLInputElement;
const withSessionCid = (cid?: string) => {
  localStorage.clear();
  save({ contrato: C as `0x${string}`, ...(cid ? { arte: { cidArte: 'x', cidJson: cid, origem: 'gerada' as const, conferida: true } } : {}) });
};
const NOTICE_CID = /Este não é o código \(CID\) do certificado da sua sessão/;
const promptIssue = () => screen.getAllByLabelText(/^Texto:/)[1].textContent!;

it('mesmo contrato da Sessão e ?cid= de outro: avisa; "Usar o da sessão" restaura o CID e o prompt do safeMint sai com o da Sessão', () => {
  withSessionCid(CID);
  builds(`/integracao?contrato=${C}&cid=${CID2}`);
  expect(screen.getByText(NOTICE_CID)).toBeTruthy();
  expect(screen.queryByText(/Este não é o contrato da sua sessão/)).toBeNull();
  expect(promptIssue()).toContain(`ipfs://${CID2}`);
  fireEvent.click(screen.getByRole('button', { name: 'Usar o da sessão' }));
  expect(fieldCid().value).toBe(CID);
  expect(screen.queryByText(NOTICE_CID)).toBeNull();
  expect(promptIssue()).toContain(`ipfs://${CID}`);
  expect(promptIssue()).not.toContain(CID2);
  withSession();
});

it('contrato E CID do link diferentes da Sessão: um aviso, e o botão restaura os dois', () => {
  withSessionCid(CID);
  builds(`/integracao?contrato=${B}&cid=${CID2}`);
  expect(screen.getByText(/Este não é o contrato da sua sessão\./)).toBeTruthy();
  expect(screen.getByText(NOTICE_CID)).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Usar o da sessão' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Usar o da sessão' }));
  expect(fieldContract().value).toBe(C);
  expect(fieldCid().value).toBe(CID);
  const t = promptIssue();
  expect(t).toContain(C);
  expect(t).toContain(`ipfs://${CID}`);
  expect(t).not.toContain(B);
  expect(t).not.toContain(CID2);
  withSession();
});

it('sem aviso de CID: Sessão sem cidJson, mesmo CID (com ipfs://), campo vazio ou CID ainda inválido', () => {
  withSession(C);
  builds(`/integracao?contrato=${C}&cid=${CID2}`);
  expect(screen.queryByText(NOTICE_CID)).toBeNull();
  cleanup();
  withSessionCid(CID);
  builds(`/integracao?contrato=${C}&cid=ipfs://${CID}`);
  expect(screen.queryByText(NOTICE_CID)).toBeNull();
  fireEvent.change(fieldCid(), { target: { value: '' } });
  expect(screen.queryByText(NOTICE_CID)).toBeNull();
  fireEvent.change(fieldCid(), { target: { value: 'bafy' } });
  expect(screen.queryByText(NOTICE_CID)).toBeNull();
  withSession();
});
