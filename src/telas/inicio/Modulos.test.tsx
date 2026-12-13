import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { REDE } from '../../cadeia/rede';
import { cadeiaMock } from '../../contracts/mock';
import { simularIpfs } from '../cadeia/ipfsFalso';
import { gravar, lerSessao, limparSessao } from '../../sessao/armazenamento';
import { limparCarteiraMudou, usarCarteiraViva } from '../../sessao/carteira';
import { instalarCarteira, removerCarteira } from '../../sessao/carteiraFalsa';
import { CriarStub } from './CriarStub';
import { EmitirModulo } from './EmitirModulo';
import { ProvaModulo } from './ProvaModulo';
import { PublicarModulo } from './PublicarModulo';

vi.mock('../../cadeia', async () => ({ cadeia: (await import('../../contracts/mock')).cadeiaMock }));

const CID = 'bafy' + 'a'.repeat(52);
const CONTRATO = '0x7a3F000000000000000000000000000000009c21';
const MEMBRO = '0x51bE0000000000000000000000000000000004aa';
const CONEXAO = { conta: MEMBRO, chainId: 11155111, saldoWei: 5n } as const;
const CID_JSON = 'bafy' + 'j'.repeat(52); // F7v1 H1-1: arte e informações são arquivos diferentes (par igual é recusado)
const ARTE = { cidArte: CID, cidJson: CID_JSON, origem: 'colada', conferida: true } as const;

const IMAGE = `ipfs://${CID}`;
const ipfsOk = () => simularIpfs({ json: 'ok', image: IMAGE, nome: 'Equipe A', arte: true });
// F7v1 P1-2: depois de conferido, o botão de entregar só libera com a marcação "é a arte e o título da nossa equipe"
const confirmarEquipe = async () => fireEvent.click(await screen.findByRole('checkbox', { name: /Esta é a arte e o título da nossa equipe/ }));

// Nenhum teste fala com a rede de verdade: o padrão é o IPFS fora do ar; cada teste liga o que precisa.
beforeEach(() => { localStorage.clear(); limparSessao(); limparCarteiraMudou(); simularIpfs({ json: 'rede', arte: false }); });
afterEach(() => { cleanup(); removerCarteira(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const botaoEmitir = () => screen.getByRole('button', { name: /^Entreg(ar|ando)/ }) as HTMLButtonElement;
const principais = (c: HTMLElement) => c.querySelectorAll('.botao-principal').length;

function montar(rota: string) {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <Routes>
        <Route path="/" element={<p>início</p>} />
        <Route path="/criar" element={<CriarStub />} />
        <Route path="/publicar" element={<PublicarModulo />} />
        <Route path="/emitir" element={<EmitirModulo />} />
        <Route path="/prova" element={<ProvaModulo />} />
      </Routes>
    </MemoryRouter>,
  );
}

// ---------- moldura e aviso ----------
it.each(['/criar', '/publicar', '/emitir', '/prova'])('%s: aviso da frase de recuperação, link ← Início e painel da sessão', (rota) => {
  montar(rota);
  expect(screen.getByRole('note').textContent).toContain('nunca pede sua frase de recuperação');
  expect(screen.getByRole('link', { name: '← Início' }).getAttribute('href')).toBe('/');
  expect(screen.getByRole('heading', { name: 'Sua sessão' })).toBeTruthy();
  expect(screen.getAllByRole('note')).toHaveLength(1); // uma vez por página (o Conectar não repete)
});

it('/criar é um stub com texto e link de volta', () => {
  montar('/criar');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Criar o certificado');
  expect(screen.getByText('Esta parte chega em breve.')).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: '← Início' }));
  expect(screen.getByText('início')).toBeTruthy();
});

// ---------- Já tenho contrato (migrado de Assistente.leves/Assistente) ----------
it('"Já tenho contrato" sem carteira não chama checarContrato', () => {
  const espiao = vi.spyOn(cadeiaMock, 'checarContrato');
  montar('/emitir');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: CONTRATO } });
  fireEvent.click(screen.getByText('Checar contrato'));
  expect(screen.getByText('Conecte a carteira primeiro.')).toBeTruthy();
  expect(espiao).not.toHaveBeenCalled();
});

it('endereço vazio mostra "Cole o endereço do contrato."', () => {
  montar('/emitir');
  expect(screen.getByText('Cole o endereço do contrato.')).toBeTruthy();
});

async function checarAtalho(reconhecido: boolean) {
  const espiao = vi.spyOn(cadeiaMock, 'checarContrato').mockResolvedValue({ ok: true, reconhecido });
  ipfsOk(); // com o IPFS fora do ar a conferência dos códigos também levanta um alerta; aqui o foco é o contrato
  gravar({ conexao: CONEXAO, arte: ARTE });
  montar('/emitir');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: CONTRATO } });
  fireEvent.click(screen.getByText('Checar contrato'));
  return espiao;
}

it('atalho com contrato não reconhecido: avisa, não segue sozinho; "Continuar mesmo assim" segue', async () => {
  await checarAtalho(false);
  expect((await screen.findByRole('alert')).textContent).toContain('Este contrato não é o de referência deste site');
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
  fireEvent.click(screen.getByText('Continuar mesmo assim'));
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  expect(lerSessao().contrato).toBe(CONTRATO);
});

it('atalho com contrato não reconhecido: trocar o endereço limpa o aviso', async () => {
  await checarAtalho(false);
  await screen.findByText('Continuar mesmo assim');
  fireEvent.change(screen.getByLabelText(/Endereço do contrato/), { target: { value: MEMBRO } });
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

it('atalho com contrato reconhecido: vai direto, sem aviso', async () => {
  await checarAtalho(true);
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  expect(screen.queryByText('Continuar mesmo assim')).toBeNull();
});

// ---------- trava de CIDs no /emitir (M1-1: Emitir CONFERE SEMPRE) ----------
const montarEmitir = (arte: typeof ARTE | { cidArte: string; cidJson: string; origem: 'gerada' | 'colada'; conferida: boolean } = ARTE) => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte });
  const r = montar('/emitir');
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  return r;
};

it('(a) conferida=true na Sessão mas o JSON não abre (404): Emitir desabilitado, com o motivo ao lado, e nada é enviado', async () => {
  simularIpfs({ json: '404', arte: true });
  const espiao = vi.spyOn(cadeiaMock, 'emitir');
  montarEmitir();
  expect(lerSessao().arte?.conferida).toBe(true);
  expect(await screen.findByText(/Não deu para confirmar os códigos/)).toBeTruthy();
  expect(botaoEmitir().disabled).toBe(true);
  expect(botaoEmitir().getAttribute('aria-describedby')).toBe(screen.getByText(/Não deu para confirmar os códigos/).id);
  fireEvent.click(botaoEmitir());
  expect(espiao).not.toHaveBeenCalled();
});

it('(a2) rede caída (fetch rejeita): também trava', async () => {
  simularIpfs({ json: 'rede', arte: false });
  montarEmitir();
  expect(await screen.findByText(/Seu gateway parece bloqueado/)).toBeTruthy();
  expect(botaoEmitir().disabled).toBe(true);
});

it('enquanto confere: mostra "Conferindo os códigos no IPFS…" e o botão fica desabilitado', async () => {
  simularIpfs({ json: 'pendente', arte: true });
  montarEmitir();
  expect(screen.getAllByText(/Conferindo os códigos no IPFS/).length).toBeGreaterThan(0);
  expect(botaoEmitir().disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Conferir de novo' }) as HTMLButtonElement).disabled).toBe(true);
});

it('(b) conferida=true, JSON e arte abrem e image bate: libera sozinho, sem clique', async () => {
  ipfsOk();
  montarEmitir();
  expect(botaoEmitir().disabled).toBe(true); // antes da resposta
  expect(await screen.findByText(/Tudo certo: JSON e arte abriram e batem/)).toBeTruthy();
  expect(botaoEmitir().disabled).toBe(true); // conferiu, mas falta a marcação da equipe (P1-2)
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
});

it('arte gerada com conferida=false: também confere sozinha ao entrar e libera', async () => {
  ipfsOk();
  montarEmitir({ ...ARTE, origem: 'gerada', conferida: false });
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
});

it('(c) o image do JSON não aponta para a arte: trava e avisa', async () => {
  simularIpfs({ json: 'ok', image: 'ipfs://bafy' + 'b'.repeat(52), arte: true });
  montarEmitir();
  expect(await screen.findByText(/O JSON aponta para outra arte: cole o par certo ou crie de novo/)).toBeTruthy();
  expect(botaoEmitir().disabled).toBe(true);
  // item 4 (B-5): abrir no celular não conserta um JSON de outra arte, então a caixa nem existe
  expect(screen.queryByRole('checkbox')).toBeNull();
});

it('(d) JSON abre e a arte não (a rede respondeu): trava SEM a caixa do celular e diz que a arte não abriu como imagem', async () => {
  simularIpfs({ json: 'ok', image: IMAGE, arte: false });
  montarEmitir();
  expect(await screen.findByText('A arte não abriu como imagem: confira o código da arte.')).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull(); // H1-3: nem a caixa do celular nem a marcação da equipe
  expect(botaoEmitir().disabled).toBe(true);
});

it('(d2) rede bloqueada (nenhum gateway responde, nem ao controle): a caixa do celular aparece; com ela e a marcação da equipe libera, e desmarcar trava de novo', async () => {
  simularIpfs({ json: 'rede', arte: false });
  montarEmitir();
  const caixa = await screen.findByRole('checkbox', { name: /Abri no celular: a arte aparece como imagem/ });
  expect(botaoEmitir().disabled).toBe(true);
  fireEvent.click(caixa);
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  fireEvent.click(caixa);
  expect(botaoEmitir().disabled).toBe(true);
});

it('todos os servidores respondem 429: é "falhou" (não "bloqueado") e a tela diz que estão ocupados', async () => {
  simularIpfs({ json: '429', arte: true });
  montarEmitir();
  expect((await screen.findByText(/O código não abriu como arquivo de informações do certificado/)).textContent).toContain('confira de novo em 1 minuto');
  expect(screen.queryByRole('checkbox')).toBeNull(); // H1-3: a rede respondeu, então não há caixa do celular
  expect(screen.queryByText(/rede da escola/)).toBeNull();
  expect(botaoEmitir().disabled).toBe(true);
});

it('"Conferir de novo" repete a conferência e libera quando o IPFS volta', async () => {
  const f = simularIpfs({ json: '404', arte: true });
  montarEmitir();
  await screen.findByText(/Não deu para confirmar os códigos/);
  const antes = f.buscar.mock.calls.length;
  ipfsOk();
  fireEvent.click(screen.getByRole('button', { name: 'Conferir de novo' }));
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  expect(antes).toBeGreaterThan(0);
});

it('(e) sem arte na Sessão: diz o que falta, com link para /criar e o link discreto "Já tenho os códigos (CID)"', async () => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  expect(screen.getByText('Falta a arte do certificado.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Crie a arte' }).getAttribute('href')).toBe('/criar');
  expect(screen.getByText(/Falta a arte do certificado: crie a arte/)).toBeTruthy(); // o motivo ao lado do botão
  expect(botaoEmitir().disabled).toBe(true);
  expect(screen.queryByLabelText('CID do JSON')).toBeNull();
  const discreto = screen.getByRole('button', { name: 'Já tenho os códigos (CID)' });
  expect(discreto.className).toContain('botao-discreto');
  expect(principais(document.body)).toBe(1); // só o Entregar
});

it('(e) colar, conferir e liberar grava a arte como colada e segue para a conferência sem repetir o fetch', async () => {
  const f = ipfsOk();
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID_JSON } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar: emitir certificados' }));
  expect(lerSessao().arte).toEqual({ cidArte: CID, cidJson: CID_JSON, origem: 'colada', conferida: true });
  expect(await screen.findByText(/Os códigos foram conferidos agora/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  expect(f.buscar).toHaveBeenCalledTimes(1); // a do painel; o módulo não repetiu
});

it('(e) colou, conferiu com falha e marcou a caixa do celular: continua liberado ao gravar a arte', async () => {
  simularIpfs({ json: 'rede', arte: false }); // H1-3: a caixa só existe com a rede bloqueada
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID_JSON } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar: emitir certificados' }));
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  // item 5 (B-2): liberado só pela caixa, o aviso não diz que o site conferiu
  expect(screen.getByText('Você confirmou que abriu no celular; o site não conseguiu conferir.')).toBeTruthy();
  expect(screen.queryByText(/Os códigos foram conferidos agora/)).toBeNull();
});

it('item 4: no painel, par cujo JSON aponta para outra arte: sem caixa e sem "Continuar" (a arte errada não pode ser liberada)', async () => {
  simularIpfs({ json: 'ok', image: 'ipfs://bafy' + 'b'.repeat(52), arte: true });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID_JSON } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  expect(await screen.findByText(/O JSON aponta para outra arte: cole o par certo ou crie de novo/)).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Continuar: emitir certificados' })).toBeNull();
});

// ---------- T-10 volta 1, item 1: o código do lote só muda pelo painel, que confere ----------
const CID_NOVO_ARTE = 'bafy' + 'c'.repeat(52);
const CID_NOVO_JSON = 'bafy' + 'd'.repeat(52);
const colarNoPainel = (arte: string, json: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: arte } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: json } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
};

it('item 1: trocar o código pelo painel com par que CONFERE libera e emite com o código NOVO', async () => {
  simularIpfs({ json: 'ok', image: `ipfs://${CID_NOVO_ARTE}`, arte: true });
  const espiao = vi.spyOn(cadeiaMock, 'emitir');
  montarEmitir();
  expect((screen.getByLabelText('CID do JSON deste lote') as HTMLInputElement).readOnly).toBe(true);
  colarNoPainel(CID_NOVO_ARTE, CID_NOVO_JSON);
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar: emitir certificados' }));
  await waitFor(() => expect((screen.getByLabelText('CID do JSON deste lote') as HTMLInputElement).value).toBe(CID_NOVO_JSON));
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  fireEvent.click(botaoEmitir());
  await waitFor(() => expect(espiao).toHaveBeenCalled());
  expect(espiao.mock.calls[0][2]).toBe(`ipfs://${CID_NOVO_JSON}`);
  await screen.findAllByText('emitido ✓'); // espera o envio acabar: a trava de "envio em curso" é global
});

it('item 1: par que NÃO confere no painel não troca o código: continua travado, sem "Continuar" e sem caixa de confirmar CID', async () => {
  simularIpfs({ json: '404', arte: true });
  const espiao = vi.spyOn(cadeiaMock, 'emitir');
  montarEmitir();
  await screen.findByText(/Não deu para confirmar os códigos/);
  simularIpfs({ json: 'ok', image: 'ipfs://bafy' + 'e'.repeat(52), arte: true }); // image aponta para outra arte
  colarNoPainel(CID_NOVO_ARTE, CID_NOVO_JSON);
  expect((await screen.findAllByText(/aponta para outra arte/)).length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: 'Continuar: emitir certificados' })).toBeNull();
  expect(botaoEmitir().disabled).toBe(true);
  expect(lerSessao().arte?.cidJson).toBe(CID_JSON);
  expect(screen.queryByLabelText(/Confirmo que abri esse CID/)).toBeNull();
  fireEvent.click(botaoEmitir());
  expect(espiao).not.toHaveBeenCalled();
});

it('(f) sair e voltar confere de novo: conferida=true gravada pela entrada anterior não vale', async () => {
  const f = ipfsOk();
  const r = montarEmitir();
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  expect(f.buscar).toHaveBeenCalledTimes(1);
  r.unmount();
  simularIpfs({ json: '404', arte: true }); // agora o IPFS falha
  montarEmitir();
  await screen.findByText(/Não deu para confirmar os códigos/);
  expect(botaoEmitir().disabled).toBe(true);
});

it('T10-08: a 2ª entrada com a arte fora do gateway mostra "não abriu" e trava, mesmo com a imagem em cache do navegador', async () => {
  const cache = new Set<string>(); // o cache de imagens do navegador sobrevive à troca de tela
  simularIpfs({ json: 'ok', image: IMAGE, arte: true }, cache);
  const r = montarEmitir();
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  r.unmount();
  simularIpfs({ json: 'ok', image: IMAGE, arte: false }, cache); // a arte sumiu do gateway (404)
  montarEmitir();
  expect(await screen.findByText(/Arte:/)).toBeTruthy();
  await screen.findByText('A arte não abriu como imagem: confira o código da arte.');
  expect(screen.getByText(/Arte:.*não abriu/)).toBeTruthy();
  expect(screen.queryByRole('checkbox')).toBeNull(); // a rede respondeu: sem caixa do celular
  expect(botaoEmitir().disabled).toBe(true);
});

// ---------- T-10 volta 1, item 3: corrida entre pares (o resultado de A não vale para B) ----------
const ARTE_B = { cidArte: 'bafy' + 'f'.repeat(52), cidJson: 'bafy' + 'g'.repeat(52), origem: 'colada', conferida: false } as const;

it('item 3: A conferiu e liberou; a Sessão troca para B e o gateway demora: volta a "Conferindo…" e o botão trava', async () => {
  ipfsOk();
  montarEmitir();
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  simularIpfs({ json: 'pendente', arte: true }); // B nunca responde
  act(() => gravar({ arte: ARTE_B }));
  expect(botaoEmitir().disabled).toBe(true);
  expect(screen.getAllByText('Conferindo os códigos no IPFS…').length).toBeGreaterThan(0);
  expect(botaoEmitir().getAttribute('aria-describedby')).toBe(screen.getAllByText('Conferindo os códigos no IPFS…').find((e) => e.id)!.id);
});

it('item 3: caixa "abri no celular" e marcação da equipe feitas para A; a Sessão troca para B: as duas voltam desmarcadas e o botão trava', async () => {
  simularIpfs({ json: 'rede', arte: false });
  montarEmitir();
  const caixaA = await screen.findByRole('checkbox', { name: /Abri no celular/ });
  fireEvent.click(caixaA);
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  act(() => gravar({ arte: ARTE_B }));
  const caixaB = (await screen.findByRole('checkbox', { name: /Abri no celular/ })) as HTMLInputElement;
  await waitFor(() => expect(screen.getByText(/Arte:.*sem resposta/)).toBeTruthy());
  expect(caixaB.checked).toBe(false);
  expect(screen.queryByRole('checkbox', { name: /nossa equipe/ })).toBeNull(); // a marcação de A não vale para B
  expect(botaoEmitir().disabled).toBe(true);
});

it('(f2) voltar com o IPFS bom também chama o fetch outra vez', async () => {
  const f = ipfsOk();
  const r = montarEmitir();
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  r.unmount();
  montarEmitir();
  await waitFor(() => expect(f.buscar).toHaveBeenCalledTimes(2));
  expect(botaoEmitir().disabled).toBe(true); // a marcação da entrada anterior não vale (P1-2)
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
});

it('a trava vale para todo o /emitir: com a conferência falhando o botão "Tentar de novo" também fica travado', async () => {
  simularIpfs({ json: '404', arte: true });
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE, resultados: [{ membro: MEMBRO as never, status: 'falhou', erro: 'recusado' }] });
  montar('/emitir');
  await screen.findByText(/Não deu para confirmar os códigos/);
  expect((screen.getByRole('button', { name: /Tentar de novo só os que falharam/ }) as HTMLButtonElement).disabled).toBe(true);
});

it('1 botão principal em cada estado do /emitir (Entregar; o painel dos códigos e "Conferir de novo" são secundários)', async () => {
  ipfsOk();
  const r = montarEmitir();
  expect(principais(r.container)).toBe(1);
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  expect(principais(r.container)).toBe(1);
  fireEvent.click(screen.getByRole('button', { name: 'Já tenho os códigos (CID)' }));
  expect(principais(r.container)).toBe(1);
  expect(botaoEmitir().className).toContain('botao-principal');
});

// ---------- F7v1 P1-1/P1-2: o Emitir mostra o que vai para a cadeia e pede a marcação da equipe ----------
const caixaEquipe = () => screen.queryByRole('checkbox', { name: /Esta é a arte e o título da nossa equipe/ }) as HTMLInputElement | null;

it('P1-1: com o par de A conferido, aparecem a arte (img do gateway com o cidArte) e o título lido do arquivo, antes do botão', async () => {
  simularIpfs({ json: 'ok', image: IMAGE, nome: 'Equipe A', arte: true });
  montarEmitir();
  await confirmarEquipe();
  const img = screen.getByRole('img', { name: 'Arte do certificado que será emitido' }) as HTMLImageElement;
  expect(img.getAttribute('src')).toBe(REDE.gatewaysIpfs[0] + CID);
  expect(screen.getByText('Equipe A')).toBeTruthy();
  // vem antes do botão de entregar
  expect(img.compareDocumentPosition(botaoEmitir()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('P1-1: sem o título lido (arquivo sem name), a tela diz que o site não conseguiu ler e manda conferir no celular', async () => {
  simularIpfs({ json: 'ok', image: IMAGE, arte: true });
  montarEmitir();
  await screen.findByText('O site não conseguiu ler o título: confira no celular.');
});

it('P1-1: liberado pelo painel "Já tenho os códigos" também mostra a arte e o título; liberado só pela caixa do celular mostra a arte e o aviso do título', async () => {
  simularIpfs({ json: 'ok', image: IMAGE, nome: 'Equipe C', arte: true });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  colarNoPainel(CID, CID_JSON);
  fireEvent.click(await screen.findByRole('button', { name: 'Continuar: emitir certificados' }));
  await confirmarEquipe();
  expect(screen.getByText('Equipe C')).toBeTruthy();
  expect(screen.getByRole('img', { name: /Arte do certificado/ }).getAttribute('src')).toBe(REDE.gatewaysIpfs[0] + CID);
  cleanup(); limparSessao();
  simularIpfs({ json: 'rede', arte: false });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  colarNoPainel(CID, CID_JSON);
  fireEvent.click(await screen.findByRole('checkbox', { name: /Abri no celular/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar: emitir certificados' }));
  await confirmarEquipe();
  expect(screen.getByText('O site não conseguiu ler o título: confira no celular.')).toBeTruthy();
  expect(screen.getByRole('img', { name: /Arte do certificado/ })).toBeTruthy();
});

it('P1-2: conferido, mas SEM a marcação da equipe: o botão fica travado, com o motivo, e 0 chamada a cadeia.emitir; com a marcação emite', async () => {
  ipfsOk();
  const espiao = vi.spyOn(cadeiaMock, 'emitir');
  montarEmitir();
  await screen.findByText(/Tudo certo: JSON e arte abriram e batem/);
  expect(caixaEquipe()!.checked).toBe(false);
  expect(botaoEmitir().disabled).toBe(true);
  expect(screen.getByText('Marque que esta é a arte e o título da nossa equipe.').id).toBe(botaoEmitir().getAttribute('aria-describedby'));
  fireEvent.click(botaoEmitir());
  expect(espiao).not.toHaveBeenCalled();
  await confirmarEquipe();
  fireEvent.click(botaoEmitir());
  await waitFor(() => expect(espiao).toHaveBeenCalledTimes(1));
  await screen.findAllByText('emitido ✓');
});

it('P1-2: a marcação vale só para o par conferido: trocar de par, conferir de novo e recarregar a deixam desmarcada', async () => {
  ipfsOk();
  const r = montarEmitir();
  await confirmarEquipe();
  expect(botaoEmitir().disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Conferir de novo' })); // conferir de novo
  await waitFor(() => expect(caixaEquipe()?.checked).toBe(false));
  expect(botaoEmitir().disabled).toBe(true);
  await confirmarEquipe();
  simularIpfs({ json: 'ok', image: `ipfs://${ARTE_B.cidArte}`, nome: 'Equipe B', arte: true });
  act(() => gravar({ arte: ARTE_B })); // trocar de par
  await screen.findByText('Equipe B');
  expect(caixaEquipe()!.checked).toBe(false);
  expect(botaoEmitir().disabled).toBe(true);
  r.unmount(); // recarregar
  ipfsOk();
  montarEmitir();
  await screen.findByText('Equipe A');
  expect(caixaEquipe()!.checked).toBe(false);
});

// ---------- F7v1 H1-1 (par igual vindo da Sessão) ----------
it('H1-1: a Sessão com o mesmo CID nos 2 campos: nenhuma chamada à rede, trava sem caixa do celular e com o aviso dos códigos iguais', async () => {
  const f = ipfsOk();
  montarEmitir({ ...ARTE, cidJson: ARTE.cidArte });
  expect(await screen.findByText(/Os dois códigos são iguais/)).toBeTruthy();
  expect(f.buscar).not.toHaveBeenCalled();
  expect(f.imagens).toHaveLength(0);
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(botaoEmitir().disabled).toBe(true);
});

// ---------- emitir → prova ----------
const botaoProva = 'Ver a prova e o kit';
async function emitirModulos() {
  ipfsOk();
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE });
  montar('/emitir');
  await screen.findByText(/Tudo certo: JSON e arte abriram e batem/);
  await confirmarEquipe();
}
const naProva = async () => {
  await screen.findByText('Abrir no Remix');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Prova e kit');
};

it('depois de emitir, o botão leva à prova e kit', async () => {
  await emitirModulos();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Entregar a 1 membro/ }));
  await waitFor(() => expect(lerSessao().resultados[0]?.status).toBe('emitido'));
  expect((await screen.findAllByText('emitido ✓')).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByText(botaoProva));
  await naProva();
});

it('contrato guardado, sem resultados (retomada): o botão leva à prova', async () => {
  await emitirModulos();
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  fireEvent.click(screen.getByText(botaoProva));
  await naProva();
});

it('só falhou: o botão aparece e leva à prova', async () => {
  vi.spyOn(cadeiaMock, 'emitir').mockResolvedValue([{ membro: MEMBRO as never, status: 'falhou', erro: 'recusado' }]);
  await emitirModulos();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Entregar a 1 membro/ }));
  await screen.findByText(/recusado/);
  fireEvent.click(screen.getByText(botaoProva));
  await naProva();
});

// ---------- publicar e prova ----------
it('/publicar sem carteira mostra Conectar e nada de publicar; conectado mostra publicar, o atalho e depois o link para emitir', async () => {
  montar('/publicar');
  expect(screen.getByText('Conectar MetaMask')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Publicar o contrato', level: 2 })).toBeNull();
  expect(screen.queryByText('Já tenho contrato')).toBeNull();
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  expect(await screen.findByRole('heading', { name: 'Publicar o contrato', level: 2 })).toBeTruthy();
  expect(screen.getByText('Já tenho contrato')).toBeTruthy();
  expect(screen.queryByText('Continuar: entregar aos membros')).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Publicar meu contrato' }));
  const link = await screen.findByRole('link', { name: 'Continuar: entregar aos membros' });
  expect(link.getAttribute('href')).toBe('/emitir');
  expect(lerSessao().contrato).toBe(CONTRATO);
});

it('/publicar: depois de conectar, a lista de contratos de antes continua na tela e continuar grava o contrato', async () => {
  montar('/publicar');
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByText(`Continuar com o contrato ${CONTRATO}`));
  expect(lerSessao().contrato).toBe(CONTRATO);
  expect(screen.getByRole('link', { name: 'Continuar: entregar aos membros' })).toBeTruthy();
});

it('/emitir sem contrato: oferece o atalho e o link para publicar', () => {
  gravar({ conexao: CONEXAO, arte: ARTE });
  montar('/emitir');
  expect(screen.getByText('Já tenho contrato')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Publicar o contrato' }).getAttribute('href')).toBe('/publicar');
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
});

it('/prova pede carteira e contrato antes de mostrar a prova', async () => {
  montar('/prova');
  expect(screen.getByText('Conectar MetaMask')).toBeTruthy();
  expect(screen.getByText('Já tenho contrato')).toBeTruthy();
  expect(screen.queryByText('Abrir no Remix')).toBeNull();
  cleanup();
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/prova');
  await naProva();
});

// ---------- T08-15: o Conectar não some no meio da conexão ----------
it.each(['/emitir', '/prova'])('%s: com carteira e contrato já gravados na abertura, não pede para conectar', (rota) => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar(rota);
  expect(screen.queryByRole('heading', { name: 'Conectar a carteira' })).toBeNull();
});

it.each(['/emitir', '/prova'])('%s: contrato de outra conta é descartado ao conectar, e o aviso fica na tela', async (rota) => {
  vi.spyOn(cadeiaMock, 'checarContrato').mockResolvedValue({ ok: false, reconhecido: true, motivo: 'dono é outro' });
  gravar({ contrato: CONTRATO });
  montar(rota);
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  expect(await screen.findByText('O contrato guardado neste navegador não é desta carteira e foi descartado.')).toBeTruthy();
  await waitFor(() => expect(lerSessao().contrato).toBeUndefined());
  expect(screen.getByText(/^Conectado: conta /)).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Conectar a carteira' })).toBeTruthy();
});

function Vivo() { usarCarteiraViva(); return null; }
// ---------- A-P1 (T08-13): conexão descartada depois da abertura traz o Conectar de volta ----------
it.each(['/emitir', '/prova'])('%s: aberto conectado, se a conexão cai (MetaMask travada), o botão Conectar MetaMask aparece', (rota) => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar(rota);
  expect(screen.queryByText('Conectar MetaMask')).toBeNull();
  act(() => gravar({ conexao: undefined }));
  expect(screen.getByText('Conectar MetaMask')).toBeTruthy();
});

it.each(['/emitir', '/prova'])('%s: troca de conta ao vivo: o aviso "a carteira mudou" e o Conectar aparecem', async (rota) => {
  const c = instalarCarteira({ eth_accounts: [CONEXAO.conta], eth_chainId: '0xaa36a7' });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  render(<MemoryRouter initialEntries={[rota]}><Vivo /><Routes><Route path={rota} element={rota === '/emitir' ? <EmitirModulo /> : <ProvaModulo />} /></Routes></MemoryRouter>);
  expect(screen.queryByText('Sua carteira ou rede mudou. Conecte de novo.')).toBeNull();
  await c.emitir('accountsChanged', [CONTRATO]); // outra conta (a da sessão é MEMBRO)
  expect(screen.getByText('Sua carteira ou rede mudou. Conecte de novo.')).toBeTruthy();
  expect(screen.getByText('Conectar MetaMask')).toBeTruthy();
});

// ---------- B-D3 (T08-06): uma ação principal por tela no /publicar ----------
it('/publicar com contrato guardado e sem conexão: só o Conectar é principal', () => {
  gravar({ contrato: CONTRATO });
  const { container } = montar('/publicar');
  const principais = container.querySelectorAll('.botao-principal');
  expect(principais).toHaveLength(1);
  expect(principais[0]?.textContent).toBe('Conectar MetaMask');
});

it('/publicar com contrato guardado e conectado: só o "Continuar: entregar aos membros" é principal', async () => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  const { container } = montar('/publicar');
  await screen.findByRole('link', { name: 'Continuar: entregar aos membros' });
  const principais = container.querySelectorAll('.botao-principal');
  expect(principais).toHaveLength(1);
  expect(principais[0]?.textContent).toBe('Continuar: entregar aos membros');
});

// ---------- T-10 item 7: 1 botão principal por estado ----------
it('/publicar: 1 botão principal em cada estado (conectar → publicar → continuar → publicar outro)', async () => {
  const r = montar('/publicar');
  expect(principais(r.container)).toBe(1); // Conectar MetaMask
  fireEvent.click(screen.getByText('Conectar MetaMask'));
  fireEvent.click(await screen.findByRole('button', { name: 'Publicar meu contrato' }));
  const continuar = await screen.findByRole('link', { name: 'Continuar: entregar aos membros' });
  expect(principais(r.container)).toBe(1); // o link; "Publicar outro contrato" é secundário
  expect(continuar.className).toContain('botao-principal');
  fireEvent.click(screen.getByRole('button', { name: 'Publicar outro contrato' }));
  expect(principais(r.container)).toBe(1); // continua só o link; "Publicar meu contrato" do 2º é secundário
  expect(screen.getByRole('button', { name: 'Publicar meu contrato' }).className).not.toContain('botao-principal');
});

it('/publicar com carteira e sem contrato: o principal é "Publicar meu contrato"', async () => {
  gravar({ conexao: CONEXAO });
  const r = montar('/publicar');
  expect(await screen.findByRole('button', { name: 'Publicar meu contrato' })).toBeTruthy();
  expect(principais(r.container)).toBe(1);
});

it('/prova com certificados: o único principal é "Copiar o kit de entrega"', async () => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  const r = montar('/prova');
  const copiar = await screen.findByRole('button', { name: 'Copiar o kit de entrega' });
  expect(copiar.className).toContain('botao-principal');
  expect(principais(r.container)).toBe(1);
});

it('/prova: cada token tem link para /c/<contrato>/<id> e há link para /integracao com o contrato na URL', async () => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE });
  montar('/prova');
  const publicas = await screen.findAllByRole('link', { name: 'Página pública' });
  expect(publicas.map((a) => a.getAttribute('href'))).toEqual([`/c/${CONTRATO}/0`, `/c/${CONTRATO}/1`]);
  expect(screen.getByRole('link', { name: 'Mostrar no seu site' }).getAttribute('href')).toBe(`/integracao?contrato=${CONTRATO}&cid=${CID_JSON}`);
});
