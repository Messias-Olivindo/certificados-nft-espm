import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cadeiaMock } from '../../contracts/mock';
import * as conferir from '../../metadado/conferirCids';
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
const ARTE = { cidArte: CID, cidJson: CID, origem: 'colada', conferida: true } as const;

beforeEach(() => { localStorage.clear(); limparSessao(); limparCarteiraMudou(); });
afterEach(() => { cleanup(); removerCarteira(); vi.restoreAllMocks(); });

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

// ---------- trava de CIDs no /emitir ----------
it('sem arte conferida não aparece TelaEmitir; com a caixa marcada aparece "Continuar: emitir certificados" e libera', async () => {
  vi.spyOn(conferir, 'conferirCids').mockResolvedValue({ json: 'bloqueado', arte: 'bloqueado', imageBate: null, liberaEmissao: false });
  gravar({ conexao: CONEXAO, contrato: CONTRATO });
  montar('/emitir');
  expect(screen.getByText('Antes de emitir, confira os CIDs da arte e do JSON.')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
  expect(screen.queryByText('Emitir certificados')).toBeNull();
  expect(screen.queryByRole('button', { name: /Continuar/ })).toBeNull();
  fireEvent.change(screen.getByLabelText('CID da arte'), { target: { value: CID } });
  fireEvent.change(screen.getByLabelText('CID do JSON'), { target: { value: CID } });
  fireEvent.click(screen.getByText('Conferir CIDs'));
  fireEvent.click(await screen.findByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar: emitir certificados' }));
  expect(lerSessao().arte).toEqual({ cidArte: CID, cidJson: CID, origem: 'colada', conferida: true });
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  expect(screen.queryByText('Antes de emitir, confira os CIDs da arte e do JSON.')).toBeNull();
});

it('arte gerada mas não conferida: a trava continua', () => {
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: { ...ARTE, origem: 'gerada', conferida: false } });
  montar('/emitir');
  expect(screen.getByText('Antes de emitir, confira os CIDs da arte e do JSON.')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Emitir certificados' })).toBeNull();
});

// ---------- emitir → prova ----------
const botaoProva = 'Ver a prova e o kit';
function emitirModulos() {
  gravar({ conexao: CONEXAO, contrato: CONTRATO, arte: ARTE });
  montar('/emitir');
}
const naProva = async () => {
  await screen.findByText('Abrir no Remix');
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Prova e kit');
};

it('depois de emitir, o botão leva à prova e kit', async () => {
  emitirModulos();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Emitir 1 certificado/ }));
  await waitFor(() => expect(lerSessao().resultados[0]?.status).toBe('emitido'));
  expect((await screen.findAllByText('emitido ✓')).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByText(botaoProva));
  await naProva();
});

it('contrato guardado, sem resultados (retomada): o botão leva à prova', async () => {
  emitirModulos();
  expect(await screen.findByRole('heading', { name: 'Emitir certificados' })).toBeTruthy();
  fireEvent.click(screen.getByText(botaoProva));
  await naProva();
});

it('só falhou: o botão aparece e leva à prova', async () => {
  vi.spyOn(cadeiaMock, 'emitir').mockResolvedValue([{ membro: MEMBRO as never, status: 'falhou', erro: 'recusado' }]);
  emitirModulos();
  fireEvent.change(screen.getByLabelText(/Endereços das carteiras/), { target: { value: MEMBRO } });
  fireEvent.click(screen.getByRole('button', { name: /Emitir 1 certificado/ }));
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
  fireEvent.click(await screen.findByRole('button', { name: 'Publicar' }));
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
