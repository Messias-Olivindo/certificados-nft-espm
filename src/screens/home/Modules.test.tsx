import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NETWORK } from '../../chain/network';
import { mockChain } from '../../contracts/mock';
import { simulateIpfs } from '../chain/ipfsFake';
import { save, readSession, clearSession } from '../../session/storage';
import { clearWalletChanged, useWalletLive } from '../../session/wallet';
import { installWallet, removeWallet } from '../../session/walletFake';
import { Shell } from '../../ui/Shell';
import { CreateStub } from './CreateStub';
import { IssueModule } from './IssueModule';
import { ProofModule } from './ProofModule';
import { PublishModule } from './PublishModule';

vi.mock('../../chain', async () => ({ chain: (await import('../../contracts/mock')).mockChain }));

const CID = 'bafy' + 'a'.repeat(52);
const CONTRACT = '0x7a3F000000000000000000000000000000009c21';
const MEMBER = '0x51bE0000000000000000000000000000000004aa';
const CONNECTION = { conta: MEMBER, chainId: 11155111, saldoWei: 5n } as const;
const CID_JSON = 'bafy' + 'j'.repeat(52); // F7v1 H1-1: arte e informações são arquivos diferentes (par igual é recusado)
const ARTWORK = { cidArte: CID, cidJson: CID_JSON, origem: 'colada', conferida: true } as const;

const IMAGE = `ipfs://${CID}`;
const ipfsOk = () => simulateIpfs({ json: 'ok', image: IMAGE, nome: 'Equipe A', arte: true });
// F7v1 P1-2: depois de conferido, o botão de entregar só libera com a marcação "é a arte e o título da nossa equipe"
const confirmTeam = async () => fireEvent.click(await screen.findByRole('checkbox', { name: /Esta é a arte e o título da nossa equipe/ }));

// Nenhum teste fala com a rede de verdade: o padrão é o IPFS fora do ar; cada teste liga o que precisa.
beforeEach(() => { localStorage.clear(); clearSession(); clearWalletChanged(); simulateIpfs({ json: 'rede', arte: false }); });
afterEach(() => { cleanup(); removeWallet(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const buttonIssue = () => screen.getByRole('button', { name: /^Entreg(ar|ando)/ }) as HTMLButtonElement;
// A entrega passa pela folha de confirmação: gatilho e depois "Entregar agora".
const deliver = () => { fireEvent.click(buttonIssue()); fireEvent.click(screen.getByRole('button', { name: 'Entregar agora' })); };
// Conta só os principais visíveis: o painel da carteira, fechado, fica no DOM (`hidden`) com o "Conectar MetaMask" dentro.
const main = (c: HTMLElement) => [...c.querySelectorAll('.botao-principal')].filter((b) => !b.closest('[hidden]')).length;

function build(route: string) {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <Routes>
        <Route element={<Shell />}>
          <Route path="/" element={<p>início</p>} />
          <Route path="/criar" element={<CreateStub />} />
          <Route path="/publicar" element={<PublishModule />} />
          <Route path="/emitir" element={<IssueModule />} />
          <Route path="/prova" element={<ProofModule />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const blocker = (title: 'Antes, conecte a carteira' | 'Antes, publique o contrato') => screen.queryByRole('note', { name: title });
const topButton = () => document.querySelector('button.ui-carteira') as HTMLButtonElement; // o do topo (o do cartão fica dentro do bloqueio)
const panelOpen = () => topButton().getAttribute('aria-expanded') === 'true';
// Abre o painel do topo pelo cartão de bloqueio, como o aluno faz.
const openByBlocker = () => fireEvent.click(within(blocker('Antes, conecte a carteira')!).getByRole('button', { name: 'Conectar carteira' }));
const connectInPanel = () => fireEvent.click(screen.getByRole('button', { name: 'Conectar MetaMask' }));
const closedBy = (text: string) => (screen.getByText(text).closest('details') as HTMLDetailsElement).open === false;

// ---------- moldura e aviso ----------
it.each(['/criar', '/publicar', '/emitir', '/prova'])('%s: a frase de recuperação aparece uma vez (na casca), com link ← Início e a sessão no rodapé fechado', (route) => {
  build(route);
  const phrase = screen.getAllByRole('note').filter((n) => n.textContent?.includes('nunca pede sua frase de recuperação'));
  expect(phrase).toHaveLength(1); // o módulo não repete; o cartão de bloqueio é outro note
  expect(screen.getByRole('link', { name: '← Início' }).getAttribute('href')).toBe('/');
  const footer = screen.getByRole('contentinfo');
  expect((footer.querySelector('details') as HTMLDetailsElement).open).toBe(false);
  expect(within(footer).getByRole('heading', { name: 'Sua sessão' })).toBeTruthy();
});

it('/criar é um stub com texto e link de volta', () => {
  build('/criar');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Criar o certificado');
  expect(screen.getByText('Esta parte chega em breve.')).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: '← Início' }));
  expect(screen.getByText('início')).toBeTruthy();
});

// ---------- Já tenho um contrato (migrado de Assistente.leves/Assistente) ----------
it('"Já tenho um contrato" sem carteira não chama checarContrato', () => {
  const spy = vi.spyOn(mockChain, 'checarContrato');
  build('/emitir');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: CONTRACT } });
  fireEvent.click(screen.getByText('Checar contrato'));
  expect(screen.getByText('Conecte a carteira primeiro.')).toBeTruthy();
  expect(spy).not.toHaveBeenCalled();
});

it('endereço vazio mostra "Cole o endereço do contrato."', () => {
  build('/emitir');
  expect(screen.getByText('Cole o endereço do contrato.')).toBeTruthy();
});

async function checkShortcut(recognized: boolean) {
  const spy = vi.spyOn(mockChain, 'checarContrato').mockResolvedValue({ ok: true, reconhecido: recognized });
  ipfsOk(); // com o IPFS fora do ar a conferência dos códigos também levanta um alerta; aqui o foco é o contrato
  save({ conexao: CONNECTION, arte: ARTWORK });
  build('/emitir');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: CONTRACT } });
  fireEvent.click(screen.getByText('Checar contrato'));
  return spy;
}

it('atalho com contrato não reconhecido: avisa, não segue sozinho; "Continuar mesmo assim" segue', async () => {
  await checkShortcut(false);
  expect((await screen.findByRole('alert')).textContent).toContain('Este contrato não é o de referência deste site');
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
  fireEvent.click(screen.getByText('Continuar mesmo assim'));
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  expect(readSession().contrato).toBe(CONTRACT);
});

it('atalho com contrato não reconhecido: trocar o endereço limpa o aviso', async () => {
  await checkShortcut(false);
  await screen.findByText('Continuar mesmo assim');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: MEMBER } });
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

it('atalho com contrato reconhecido: vai direto, sem aviso', async () => {
  await checkShortcut(true);
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

// ---------- trava de CIDs no /emitir (M1-1: Emitir CONFERE SEMPRE) ----------
const buildIssue = (artwork: typeof ARTWORK | { cidArte: string; cidJson: string; origem: 'gerada' | 'colada'; conferida: boolean } = ARTWORK) => {
  save({ conexao: CONNECTION, contrato: CONTRACT, arte: artwork });
  const r = build('/emitir');
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBER } });
  return r;
};

it('(a) conferida=true na Sessão mas o JSON não abre (404): Emitir desabilitado, com o motivo ao lado, e nada é enviado', async () => {
  simulateIpfs({ json: '404', arte: true });
  const spy = vi.spyOn(mockChain, 'emitir');
  buildIssue();
  expect(readSession().arte?.conferida).toBe(true);
  expect(await screen.findByText(/Não deu para confirmar os códigos/)).toBeTruthy();
  expect(buttonIssue().disabled).toBe(true);
  expect(buttonIssue().getAttribute('aria-describedby')).toBe(screen.getByText(/Não deu para confirmar os códigos/).id);
  fireEvent.click(buttonIssue());
  expect(spy).not.toHaveBeenCalled();
});

it('(a2) rede caída (fetch rejeita): também trava', async () => {
  simulateIpfs({ json: 'rede', arte: false });
  buildIssue();
  expect(await screen.findByText(/Seu gateway parece bloqueado/)).toBeTruthy();
  expect(buttonIssue().disabled).toBe(true);
});

it('enquanto confere: mostra "Conferindo os códigos no IPFS…" e o botão fica desabilitado', async () => {
  simulateIpfs({ json: 'pendente', arte: true });
  buildIssue();
  expect(screen.getAllByText(/Conferindo os códigos no IPFS/).length).toBeGreaterThan(0);
  expect(buttonIssue().disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Conferir de novo' }) as HTMLButtonElement).disabled).toBe(true);
});

it('(b) conferida=true, JSON e arte abrem e image bate: libera sozinho, sem clique', async () => {
  ipfsOk();
  buildIssue();
  expect(buttonIssue().disabled).toBe(true); // antes da resposta
  expect(await screen.findByText(/Tudo certo: JSON e arte abriram e batem/)).toBeTruthy();
  expect(buttonIssue().disabled).toBe(true); // conferiu, mas falta a marcação da equipe (P1-2)
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
});

it('arte gerada com conferida=false: também confere sozinha ao entrar e libera', async () => {
  ipfsOk();
  buildIssue({ ...ARTWORK, origem: 'gerada', conferida: false });
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
});

it('(c) o image do JSON não aponta para a arte: trava e avisa', async () => {
  simulateIpfs({ json: 'ok', image: 'ipfs://bafy' + 'b'.repeat(52), arte: true });
  buildIssue();
  expect(await screen.findByText(/O JSON aponta para outra arte: cole o par certo ou crie de novo/)).toBeTruthy();
  expect(buttonIssue().disabled).toBe(true);
  // item 4 (B-5): abrir no celular não conserta um JSON de outra arte, então a caixa nem existe
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('(d) JSON abre e a arte não (a rede respondeu): trava SEM a caixa do celular e diz que a arte não abriu como imagem', async () => {
  simulateIpfs({ json: 'ok', image: IMAGE, arte: false });
  buildIssue();
  expect(await screen.findByText('A arte não abriu como imagem: confira o código da arte.')).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull(); // H1-3: nem a caixa do celular nem a marcação da equipe
  expect(buttonIssue().disabled).toBe(true);
});

it('(d2) rede bloqueada (nenhum gateway responde, nem ao controle): a caixa do celular aparece; com ela e a marcação da equipe libera, e desmarcar trava de novo', async () => {
  simulateIpfs({ json: 'rede', arte: false });
  buildIssue();
  const checkbox = await screen.findByRole('checkbox', { name: /Abri no celular: a arte aparece como imagem/ });
  expect(buttonIssue().disabled).toBe(true);
  fireEvent.click(checkbox);
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  fireEvent.click(checkbox);
  expect(buttonIssue().disabled).toBe(true);
});

it('todos os servidores respondem 429: é "falhou" (não "bloqueado") e a tela diz que estão ocupados', async () => {
  simulateIpfs({ json: '429', arte: true });
  buildIssue();
  expect((await screen.findByText(/O código não abriu como arquivo de informações do certificado/)).textContent).toContain('confira de novo em 1 minuto');
  expect(screen.queryByRole('checkbox')).toBeNull(); // H1-3: a rede respondeu, então não há caixa do celular
  expect(screen.queryByText(/rede da escola/)).toBeNull();
  expect(buttonIssue().disabled).toBe(true);
});

it('"Conferir de novo" repete a conferência e libera quando o IPFS volta', async () => {
  const f = simulateIpfs({ json: '404', arte: true });
  buildIssue();
  await screen.findByText(/Não deu para confirmar os códigos/);
  const antes = f.buscar.mock.calls.length;
  ipfsOk();
  fireEvent.click(screen.getByRole('button', { name: 'Conferir de novo' }));
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  expect(antes).toBeGreaterThan(0);
});

it('(e) sem arte na Sessão: diz o que falta, com link para /criar e o link discreto "Já tenho os códigos (CID)"', async () => {
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/emitir');
  expect(screen.getByText('Falta a arte do certificado.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Crie a arte' }).getAttribute('href')).toBe('/criar');
  expect(screen.getByText(/Falta a arte do certificado: crie a arte/)).toBeTruthy(); // o motivo ao lado do botão
  expect(buttonIssue().disabled).toBe(true);
  expect(screen.queryByLabelText('CID do JSON')).toBeNull();
  const discreet = screen.getByRole('button', { name: 'Já tenho os códigos (CID)' });
  expect(discreet.className).toContain('botao-discreto');
  expect(main(document.body)).toBe(1); // só o Entregar
});

it('(e) colar, conferir e liberar grava a arte como colada e segue para a conferência sem repetir o fetch', async () => {
  const f = ipfsOk();
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/emitir');
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID_JSON } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar: emitir certificados' }));
  expect(readSession().arte).toEqual({ cidArte: CID, cidJson: CID_JSON, origem: 'colada', conferida: true });
  expect(await screen.findByText(/Os códigos foram conferidos agora/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBER } });
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  expect(f.buscar).toHaveBeenCalledTimes(1); // a do painel; o módulo não repetiu
});

it('(e) colou, conferiu com falha e marcou a caixa do celular: continua liberado ao gravar a arte', async () => {
  simulateIpfs({ json: 'rede', arte: false }); // H1-3: a caixa só existe com a rede bloqueada
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/emitir');
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID_JSON } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar: emitir certificados' }));
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBER } });
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  // item 5 (B-2): liberado só pela caixa, o aviso não diz que o site conferiu
  expect(screen.getByText('Você confirmou que abriu no celular; o site não conseguiu conferir.')).toBeTruthy();
  expect(screen.queryByText(/Os códigos foram conferidos agora/)).toBeNull();
});

it('item 4: no painel, par cujo JSON aponta para outra arte: sem caixa e sem "Continuar" (a arte errada não pode ser liberada)', async () => {
  simulateIpfs({ json: 'ok', image: 'ipfs://bafy' + 'b'.repeat(52), arte: true });
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/emitir');
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID_JSON } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  expect(await screen.findByText(/O JSON aponta para outra arte: cole o par certo ou crie de novo/)).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Continuar: emitir certificados' })).toBeNull();
});

// ---------- T-10 volta 1, item 1: o código do lote só muda pelo painel, que confere ----------
const CID_NEW_ARTWORK = 'bafy' + 'c'.repeat(52);
const CID_NEW_JSON = 'bafy' + 'd'.repeat(52);
const pasteInPanel = (artwork: string, json: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: artwork } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: json } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
};

it('item 1: trocar o código pelo painel com par que CONFERE libera e emite com o código NOVO', async () => {
  simulateIpfs({ json: 'ok', image: `ipfs://${CID_NEW_ARTWORK}`, arte: true });
  const spy = vi.spyOn(mockChain, 'emitir');
  buildIssue();
  expect((screen.getByLabelText('CID do JSON deste lote') as HTMLInputElement).readOnly).toBe(true);
  pasteInPanel(CID_NEW_ARTWORK, CID_NEW_JSON);
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar: emitir certificados' }));
  await waitFor(() => expect((screen.getByLabelText('CID do JSON deste lote') as HTMLInputElement).value).toBe(CID_NEW_JSON));
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBER } });
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  deliver();
  await waitFor(() => expect(spy).toHaveBeenCalled());
  expect(spy.mock.calls[0][2]).toBe(`ipfs://${CID_NEW_JSON}`);
  await screen.findAllByText('emitido ✓'); // espera o envio acabar: a trava de "envio em curso" é global
});

it('item 1: par que NÃO confere no painel não troca o código: continua travado, sem "Continuar" e sem caixa de confirmar CID', async () => {
  simulateIpfs({ json: '404', arte: true });
  const spy = vi.spyOn(mockChain, 'emitir');
  buildIssue();
  await screen.findByText(/Não deu para confirmar os códigos/);
  simulateIpfs({ json: 'ok', image: 'ipfs://bafy' + 'e'.repeat(52), arte: true }); // image aponta para outra arte
  pasteInPanel(CID_NEW_ARTWORK, CID_NEW_JSON);
  expect((await screen.findAllByText(/aponta para outra arte/)).length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Continuar: emitir certificados' })).toBeNull();
  expect(buttonIssue().disabled).toBe(true);
  expect(readSession().arte?.cidJson).toBe(CID_JSON);
  expect(screen.queryByLabelText(/Confirmo que abri esse CID/)).toBeNull();
  fireEvent.click(buttonIssue());
  expect(spy).not.toHaveBeenCalled();
});

it('(f) sair e voltar confere de novo: conferida=true gravada pela entrada anterior não vale', async () => {
  const f = ipfsOk();
  const r = buildIssue();
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  expect(f.buscar).toHaveBeenCalledTimes(1);
  r.unmount();
  simulateIpfs({ json: '404', arte: true }); // agora o IPFS falha
  buildIssue();
  await screen.findByText(/Não deu para confirmar os códigos/);
  expect(buttonIssue().disabled).toBe(true);
});

it('T10-08: a 2ª entrada com a arte fora do gateway mostra "não abriu" e trava, mesmo com a imagem em cache do navegador', async () => {
  const cache = new Set<string>(); // o cache de imagens do navegador sobrevive à troca de tela
  simulateIpfs({ json: 'ok', image: IMAGE, arte: true }, cache);
  const r = buildIssue();
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  r.unmount();
  simulateIpfs({ json: 'ok', image: IMAGE, arte: false }, cache); // a arte sumiu do gateway (404)
  buildIssue();
  expect(await screen.findByText(/Arte:/)).toBeTruthy();
  await screen.findByText('A arte não abriu como imagem: confira o código da arte.');
  expect(screen.getByText(/Arte:.*não abriu/)).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull(); // a rede respondeu: sem caixa do celular
  expect(buttonIssue().disabled).toBe(true);
});

// ---------- T-10 volta 1, item 3: corrida entre pares (o resultado de A não vale para B) ----------
const ARTWORK_B = { cidArte: 'bafy' + 'f'.repeat(52), cidJson: 'bafy' + 'g'.repeat(52), origem: 'colada', conferida: false } as const;

it('item 3: A conferiu e liberou; a Sessão troca para B e o gateway demora: volta a "Conferindo…" e o botão trava', async () => {
  ipfsOk();
  buildIssue();
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  simulateIpfs({ json: 'pendente', arte: true }); // B nunca responde
  act(() => save({ arte: ARTWORK_B }));
  expect(buttonIssue().disabled).toBe(true);
  expect(screen.getAllByText('Conferindo os códigos no IPFS…').length).toBeGreaterThan(0);
  expect(buttonIssue().getAttribute('aria-describedby')).toBe(screen.getAllByText('Conferindo os códigos no IPFS…').find((e) => e.id)!.id);
});

it('item 3: caixa "abri no celular" e marcação da equipe feitas para A; a Sessão troca para B: as duas voltam desmarcadas e o botão trava', async () => {
  simulateIpfs({ json: 'rede', arte: false });
  buildIssue();
  const checkboxA = await screen.findByRole('checkbox', { name: /Abri no celular/ });
  fireEvent.click(checkboxA);
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  act(() => save({ arte: ARTWORK_B }));
  const checkboxB = (await screen.findByRole('checkbox', { name: /Abri no celular/ })) as HTMLInputElement;
  await waitFor(() => expect(screen.getByText(/Arte:.*sem resposta/)).toBeTruthy());
  expect(checkboxB.checked).toBe(false);
  expect(screen.queryByRole('checkbox', { name: /nossa equipe/ })).toBeNull(); // a marcação de A não vale para B
  expect(buttonIssue().disabled).toBe(true);
});

it('(f2) voltar com o IPFS bom também chama o fetch outra vez', async () => {
  const f = ipfsOk();
  const r = buildIssue();
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  r.unmount();
  buildIssue();
  await waitFor(() => expect(f.buscar).toHaveBeenCalledTimes(2));
  expect(buttonIssue().disabled).toBe(true); // a marcação da entrada anterior não vale (P1-2)
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
});

it('a trava vale para todo o /emitir: com a conferência falhando o botão "Tentar de novo" também fica travado', async () => {
  simulateIpfs({ json: '404', arte: true });
  save({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK, resultados: [{ membro: MEMBER as never, status: 'falhou', erro: 'recusado' }] });
  build('/emitir');
  await screen.findByText(/Não deu para confirmar os códigos/);
  expect((screen.getByRole('button', { name: /Tentar de novo só os que falharam/ }) as HTMLButtonElement).disabled).toBe(true);
});

it('1 botão principal em cada estado do /emitir (Entregar; o painel dos códigos e "Conferir de novo" são secundários)', async () => {
  ipfsOk();
  const r = buildIssue();
  expect(main(r.container)).toBe(1);
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  expect(main(r.container)).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  expect(main(r.container)).toBe(1);
  expect(buttonIssue().className).toContain('botao-principal');
});

// ---------- F7v1 P1-1/P1-2: o Emitir mostra o que vai para a cadeia e pede a marcação da equipe ----------
const checkboxTeam = () => screen.queryByRole('checkbox', { name: /Esta é a arte e o título da nossa equipe/ }) as HTMLInputElement | null;

it('P1-1: com o par de A conferido, aparecem a arte (img do gateway com o cidArte) e o título lido do arquivo, antes do botão', async () => {
  simulateIpfs({ json: 'ok', image: IMAGE, nome: 'Equipe A', arte: true });
  buildIssue();
  await confirmTeam();
  const img = screen.getByRole('img', { name: 'Arte do certificado que será emitido' }) as HTMLImageElement;
  expect(img.getAttribute('src')).toBe(NETWORK.gatewaysIpfs[0] + CID);
  expect(screen.getByText('Equipe A')).toBeTruthy();
  // vem antes do botão de entregar
  expect(img.compareDocumentPosition(buttonIssue()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('P1-1: sem o título lido (arquivo sem name), a tela diz que o site não conseguiu ler e manda conferir no celular', async () => {
  simulateIpfs({ json: 'ok', image: IMAGE, arte: true });
  buildIssue();
  await screen.findByText('O site não conseguiu ler o título: confira no celular.');
});

it('P1-1: liberado pelo painel "Já tenho os códigos" também mostra a arte e o título; liberado só pela caixa do celular mostra a arte e o aviso do título', async () => {
  simulateIpfs({ json: 'ok', image: IMAGE, nome: 'Equipe C', arte: true });
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/emitir');
  pasteInPanel(CID, CID_JSON);
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar: emitir certificados' }));
  await confirmTeam();
  expect(screen.getByText('Equipe C')).toBeTruthy();
  expect(screen.getByRole('img', { name: /Arte do certificado/ }).getAttribute('src')).toBe(NETWORK.gatewaysIpfs[0] + CID);
  cleanup(); clearSession();
  simulateIpfs({ json: 'rede', arte: false });
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/emitir');
  pasteInPanel(CID, CID_JSON);
  fireEvent.click(await screen.findByRole('checkbox', { name: /Abri no celular/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar: emitir certificados' }));
  await confirmTeam();
  expect(screen.getByText('O site não conseguiu ler o título: confira no celular.')).toBeTruthy();
  expect(screen.getByRole('img', { name: /Arte do certificado/ })).toBeTruthy();
});

it('P1-2: conferido, mas SEM a marcação da equipe: o botão fica travado, com o motivo, e 0 chamada a cadeia.emitir; com a marcação emite', async () => {
  ipfsOk();
  const spy = vi.spyOn(mockChain, 'emitir');
  buildIssue();
  await screen.findByText(/Tudo certo: JSON e arte abriram e batem/);
  expect(checkboxTeam()!.checked).toBe(false);
  expect(buttonIssue().disabled).toBe(true);
  expect(screen.getByText('Marque que esta é a arte e o título da nossa equipe.').id).toBe(buttonIssue().getAttribute('aria-describedby'));
  fireEvent.click(buttonIssue());
  expect(spy).not.toHaveBeenCalled();
  await confirmTeam();
  deliver();
  await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
  await screen.findAllByText('emitido ✓');
});

it('P1-2: a marcação vale só para o par conferido: trocar de par, conferir de novo e recarregar a deixam desmarcada', async () => {
  ipfsOk();
  const r = buildIssue();
  await confirmTeam();
  expect(buttonIssue().disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Conferir de novo' })); // conferir de novo
  await waitFor(() => expect(checkboxTeam()?.checked).toBe(false));
  expect(buttonIssue().disabled).toBe(true);
  await confirmTeam();
  simulateIpfs({ json: 'ok', image: `ipfs://${ARTWORK_B.cidArte}`, nome: 'Equipe B', arte: true });
  act(() => save({ arte: ARTWORK_B })); // trocar de par
  await screen.findByText('Equipe B');
  expect(checkboxTeam()!.checked).toBe(false);
  expect(buttonIssue().disabled).toBe(true);
  r.unmount(); // recarregar
  ipfsOk();
  buildIssue();
  await screen.findByText('Equipe A');
  expect(checkboxTeam()!.checked).toBe(false);
});

// ---------- F7v1 H1-1 (par igual vindo da Sessão) ----------
it('H1-1: a Sessão com o mesmo CID nos 2 campos: nenhuma chamada à rede, trava sem caixa do celular e com o aviso dos códigos iguais', async () => {
  const f = ipfsOk();
  buildIssue({ ...ARTWORK, cidJson: ARTWORK.cidArte });
  expect(await screen.findByText(/Os dois códigos são iguais/)).toBeTruthy();
  expect(f.buscar).not.toHaveBeenCalled();
  expect(f.imagens).toHaveLength(0);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(buttonIssue().disabled).toBe(true);
});

// ---------- emitir → prova ----------
const buttonProof = 'Ver a prova e o kit';
async function issueModules() {
  ipfsOk();
  save({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK });
  build('/emitir');
  await screen.findByText(/Tudo certo: JSON e arte abriram e batem/);
  await confirmTeam();
}
const inProof = async () => {
  await screen.findByText('Abrir no Remix');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Prova e kit');
};

it('depois de emitir, o botão leva à prova e kit', async () => {
  await issueModules();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBER } });
  fireEvent.click(screen.getByRole('button', { name: /Entregar a 1 membro/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Entregar agora' }));
  await waitFor(() => expect(readSession().resultados[0]?.status).toBe('emitido'));
  expect((await screen.findAllByText('emitido ✓')).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByText(buttonProof));
  await inProof();
});

it('contrato guardado, sem resultados (retomada): o botão leva à prova', async () => {
  await issueModules();
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  fireEvent.click(screen.getByText(buttonProof));
  await inProof();
});

it('só falhou: o botão aparece e leva à prova', async () => {
  vi.spyOn(mockChain, 'emitir').mockResolvedValue([{ membro: MEMBER as never, status: 'falhou', erro: 'recusado' }]);
  await issueModules();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBER } });
  fireEvent.click(screen.getByRole('button', { name: /Entregar a 1 membro/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Entregar agora' }));
  await screen.findByText(/recusado/);
  fireEvent.click(screen.getByText(buttonProof));
  await inProof();
});

// ---------- publicar e prova ----------
it('/publicar sem carteira mostra o bloqueio e nada de publicar; conectado pelo painel mostra publicar, o atalho e depois o link para emitir', async () => {
  build('/publicar');
  expect(blocker('Antes, conecte a carteira')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Publicar o contrato', level: 2 })).toBeNull();
  expect(screen.queryByText('Já tenho um contrato')).toBeNull();
  openByBlocker();
  connectInPanel();
  expect(await screen.findByRole('heading', { name: 'Publicar o contrato', level: 2 })).toBeTruthy();
  expect(blocker('Antes, conecte a carteira')).toBeNull();
  expect(closedBy('Já tenho um contrato')).toBe(true);
  expect(screen.queryByText('Continuar: entregar aos membros')).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Publicar meu contrato' }));
  const link = await screen.findByRole('link', { name: 'Continuar: entregar aos membros' });
  expect(link.getAttribute('href')).toBe('/emitir');
  expect(readSession().contrato).toBe(CONTRACT);
});

it('/publicar: depois de conectar, a lista de contratos de antes continua no painel e continuar grava o contrato', async () => {
  build('/publicar');
  openByBlocker();
  connectInPanel();
  fireEvent.click(await screen.findByText(`Continuar com o contrato ${CONTRACT}`));
  expect(readSession().contrato).toBe(CONTRACT);
  expect(screen.getByRole('link', { name: 'Continuar: entregar aos membros' })).toBeTruthy();
});

// ---------- cartões de bloqueio (F: carteira no topo) ----------
it.each(['/emitir', '/prova'])('%s sem carteira: "Antes, conecte a carteira" com o botão que abre o painel; "Já tenho um contrato" visível e fechado', (route) => {
  build(route);
  const card = blocker('Antes, conecte a carteira')!;
  expect(card).toBeTruthy();
  expect(blocker('Antes, publique o contrato')).toBeNull();
  expect(within(card).getByRole('button', { name: 'Conectar carteira' }).className).toContain('botao-principal');
  expect(screen.getByText('Já tenho um contrato')).toBeTruthy();
  expect(closedBy('Já tenho um contrato')).toBe(true);
  expect(screen.queryByText('Abrir no Remix')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
});

it.each(['/emitir', '/prova'])('%s com carteira e sem contrato: "Antes, publique o contrato" com o link para o passo 2; "Já tenho um contrato" visível e fechado', (route) => {
  save({ conexao: CONNECTION, arte: ARTWORK });
  build(route);
  const card = blocker('Antes, publique o contrato')!;
  expect(card).toBeTruthy();
  expect(blocker('Antes, conecte a carteira')).toBeNull();
  const link = within(card).getByRole('link', { name: 'Ir para o passo 2: Publicar' });
  expect(link.getAttribute('href')).toBe('/publicar');
  expect(link.className).toContain('botao-principal');
  expect(closedBy('Já tenho um contrato')).toBe(true);
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
  expect(screen.queryByText('Abrir no Remix')).toBeNull();
});

it('/publicar sem carteira: o bloqueio no lugar da tela, sem Connect dentro da página; com carteira: publicar + "Já tenho um contrato" fechado', async () => {
  const { container } = build('/publicar');
  expect(blocker('Antes, conecte a carteira')).toBeTruthy();
  expect(container.querySelector('main')!.querySelector('.ui-painel')).toBeNull(); // o painel mora no topo, não na página
  expect(within(container.querySelector('main')!).queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull();
  expect(screen.queryByText('Já tenho um contrato')).toBeNull();
  cleanup();
  save({ conexao: CONNECTION });
  build('/publicar');
  expect(blocker('Antes, conecte a carteira')).toBeNull();
  expect(await screen.findByRole('button', { name: 'Publicar meu contrato' })).toBeTruthy();
  expect(closedBy('Já tenho um contrato')).toBe(true);
});

it('/prova pede carteira e contrato antes de mostrar a prova', async () => {
  build('/prova');
  expect(blocker('Antes, conecte a carteira')).toBeTruthy();
  expect(screen.queryByText('Abrir no Remix')).toBeNull();
  cleanup();
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build('/prova');
  await inProof();
  expect(screen.queryByRole('note', { name: /^Antes,/ })).toBeNull();
});

// ---------- T08-15: o Conectar não some no meio da conexão ----------
it.each(['/emitir', '/prova'])('%s: com carteira e contrato já gravados na abertura, não pede para conectar', (route) => {
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build(route);
  expect(screen.queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull();
});

// Antes (Requirements) o Conectar travava "só para um lado" para estes avisos não sumirem junto com o bloqueio. Agora eles vivem no painel do topo,
// que não desmonta: o bloqueio troca de "conecte" para "publique o contrato" e os dois avisos continuam lá.
it.each(['/emitir', '/prova'])('%s: contrato de outra conta é descartado ao conectar, e os avisos ficam no painel mesmo com o bloqueio trocando', async (route) => {
  vi.spyOn(mockChain, 'checarContrato').mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  save({ contrato: CONTRACT });
  build(route);
  expect(blocker('Antes, conecte a carteira')).toBeTruthy();
  openByBlocker();
  connectInPanel();
  expect(await screen.findByText('O contrato guardado neste navegador não é desta carteira e foi descartado.')).toBeTruthy();
  await waitFor(() => expect(readSession().contrato).toBeUndefined());
  expect(screen.getByText(/^Conectado: conta /)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Conectar a carteira' })).toBeTruthy();
  expect(panelOpen()).toBe(true);
  expect(blocker('Antes, conecte a carteira')).toBeNull(); // o bloqueio mudou (conexão feita, contrato descartado)…
  expect(blocker('Antes, publique o contrato')).toBeTruthy(); // …e os avisos acima não saíram junto
});

it.each(['/emitir', '/prova'])('%s: com o painel fechado no meio da conexão, os avisos reabrem o painel sozinhos', async (route) => {
  vi.spyOn(mockChain, 'checarContrato').mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  save({ contrato: CONTRACT });
  build(route);
  openByBlocker();
  connectInPanel();
  fireEvent.click(topButton()); // fecha antes de a resposta chegar
  expect(panelOpen()).toBe(false);
  expect(await screen.findByText('O contrato guardado neste navegador não é desta carteira e foi descartado.')).toBeTruthy();
  expect(panelOpen()).toBe(true);
});

function Live() { useWalletLive(); return null; }
// ---------- A-P1 (T08-13): conexão descartada depois da abertura traz o Conectar de volta ----------
it.each(['/emitir', '/prova'])('%s: aberto conectado, se a conexão cai (MetaMask travada), o bloqueio "conecte a carteira" e o botão do topo voltam', (route) => {
  save({ conexao: CONNECTION, contrato: CONTRACT });
  build(route);
  expect(blocker('Antes, conecte a carteira')).toBeNull();
  expect(topButton().textContent).toBe('0x51bE…04aa');
  act(() => save({ conexao: undefined }));
  expect(blocker('Antes, conecte a carteira')).toBeTruthy();
  expect(topButton().textContent).toBe('Conectar carteira');
});

it.each(['/emitir', '/prova'])('%s: troca de conta ao vivo: o painel abre sozinho com o aviso "a carteira mudou" e o Conectar', async (route) => {
  const c = installWallet({ eth_accounts: [CONNECTION.conta], eth_chainId: '0xaa36a7' });
  save({ conexao: CONNECTION, contrato: CONTRACT });
  render(<MemoryRouter initialEntries={[route]}><Live /><Routes><Route element={<Shell />}><Route path={route} element={route === '/emitir' ? <IssueModule /> : <ProofModule />} /></Route></Routes></MemoryRouter>);
  expect(screen.queryByText('Sua carteira ou rede mudou. Conecte de novo.')).toBeNull();
  expect(panelOpen()).toBe(false);
  await c.emitir('accountsChanged', [CONTRACT]); // outra conta (a da sessão é MEMBRO)
  expect(screen.getByText('Sua carteira ou rede mudou. Conecte de novo.')).toBeTruthy();
  expect(panelOpen()).toBe(true);
  expect(screen.getByRole('button', { name: 'Conectar MetaMask' })).toBeTruthy();
  expect(blocker('Antes, conecte a carteira')).toBeTruthy();
});

// ---------- B-D3 (T08-06): uma ação principal por tela no /publicar ----------
it('/publicar com contrato guardado e sem conexão: só o "Conectar carteira" do cartão é principal', () => {
  save({ contrato: CONTRACT });
  const { container } = build('/publicar');
  const principal = [...container.querySelectorAll('.botao-principal')].filter((b) => !b.closest('[hidden]'));
  expect(principal).toHaveLength(1);
  expect(principal[0]?.textContent).toBe('Conectar carteira');
  expect(principal[0]?.closest('[role="note"]')).toBeTruthy();
});

it('/publicar com contrato guardado e conectado: só o "Continuar: entregar aos membros" é principal', async () => {
  save({ conexao: CONNECTION, contrato: CONTRACT });
  const { container } = build('/publicar');
  await screen.findByRole('link', { name: 'Continuar: entregar aos membros' });
  const main = container.querySelectorAll('.botao-principal');
  expect(main).toHaveLength(1);
  expect(main[0]?.textContent).toBe('Continuar: entregar aos membros');
});

// ---------- T-10 item 7: 1 botão principal por estado ----------
it('/publicar: 1 botão principal em cada estado (conectar → publicar → continuar → publicar outro)', async () => {
  const r = build('/publicar');
  expect(main(r.container)).toBe(1); // Conectar carteira (cartão de bloqueio)
  openByBlocker();
  connectInPanel();
  fireEvent.click(await screen.findByRole('button', { name: 'Publicar meu contrato' }));
  const continueValue = await screen.findByRole('link', { name: 'Continuar: entregar aos membros' });
  expect(main(r.container)).toBe(1); // o link; "Publicar outro contrato" é secundário
  expect(continueValue.className).toContain('botao-principal');
  fireEvent.click(screen.getByRole('button', { name: 'Publicar outro contrato' }));
  expect(main(r.container)).toBe(1); // continua só o link; "Publicar meu contrato" do 2º é secundário
  expect(screen.getByRole('button', { name: 'Publicar meu contrato' }).className).not.toContain('botao-principal');
});

it('/publicar com carteira e sem contrato: o principal é "Publicar meu contrato"', async () => {
  save({ conexao: CONNECTION });
  const r = build('/publicar');
  expect(await screen.findByRole('button', { name: 'Publicar meu contrato' })).toBeTruthy();
  expect(main(r.container)).toBe(1);
});

it('/prova com certificados: o único principal é "Copiar o kit de entrega"', async () => {
  save({ conexao: CONNECTION, contrato: CONTRACT });
  const r = build('/prova');
  const copy = await screen.findByRole('button', { name: 'Copiar o kit de entrega' });
  expect(copy.className).toContain('botao-principal');
  expect(main(r.container)).toBe(1);
});

it('/prova: cada token tem link para /c/<contrato>/<id> e há link para /integracao com o contrato na URL', async () => {
  save({ conexao: CONNECTION, contrato: CONTRACT, arte: ARTWORK });
  build('/prova');
  const publicLinks = await screen.findAllByRole('link', { name: 'Página pública' });
  expect(publicLinks.map((a) => a.getAttribute('href'))).toEqual([`/c/${CONTRACT}/0`, `/c/${CONTRACT}/1`]);
  expect(screen.getByRole('link', { name: 'Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${CONTRACT}&cid=${CID_JSON}`);
});
