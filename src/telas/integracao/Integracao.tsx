import { useState } from 'react';
import { isAddress } from 'viem';
import { useSearchParams } from 'react-router-dom';
import { REDE } from '../../cadeia/rede';
import type { Endereco } from '../../contracts/tipos';
import { URL_BASE } from '../../prompt/constantes';
import { CID_VALIDO } from '../../prompt/cid';
import { gerarPrompt, type VersaoPrompt } from '../../prompt/gerarPrompt';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Modulo } from '../../ui/Modulo';
import { usarSessao } from '../../sessao/usarSessao';
import { MODULOS } from '../inicio/modulos';
import './Integracao.css';

const ENDERECO = /^0x[0-9a-fA-F]{40}$/;
// minúsculo ou maiúsculo puro não tem checksum; caixa mista precisa bater (EIP-55)
const semChecksum = (c: string) => c.slice(2) === c.slice(2).toLowerCase() || c.slice(2) === c.slice(2).toUpperCase();

// true só se a cópia realmente aconteceu
async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    // fallback: seleção + execCommand
    const t = document.createElement('textarea');
    t.value = texto;
    document.body.appendChild(t);
    t.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      t.remove();
    }
  }
}

const VERSOES: { v: VersaoPrompt; titulo: string }[] = [
  { v: 'mostrar', titulo: 'Mostrar e verificar' },
  { v: 'emitir', titulo: 'Mostrar, verificar e emitir pela MetaMask' },
];

export function Integracao() {
  const [q] = useSearchParams();
  const [sessao] = usarSessao();
  // A URL ganha da Sessão; o aluno pode editar os dois campos depois.
  const [contrato, setContrato] = useState(q.get('contrato') || sessao.contrato || '');
  const [cid, setCid] = useState(q.get('cid') || sessao.arte?.cidJson || '');
  const [copiado, setCopiado] = useState<VersaoPrompt | null>(null);
  const [falhou, setFalhou] = useState<VersaoPrompt | null>(null);

  const formatoOk = ENDERECO.test(contrato.trim());
  const valido = formatoOk && (semChecksum(contrato.trim()) || isAddress(contrato.trim(), { strict: true }));
  const erroDigitacao = formatoOk && !valido;
  // a URL vence ao abrir, mas não em silêncio: avisa quando o endereço digitado não é o da Sessão
  const outroContrato = !!sessao.contrato && formatoOk && contrato.trim().toLowerCase() !== sessao.contrato.toLowerCase();
  const cidLimpo = cid.trim().replace(/^ipfs:\/\//, '');
  const cidOk = !cidLimpo || CID_VALIDO.test(cidLimpo);
  // o CID do link também vai para o safeMint do prompt: avisa quando difere do da Sessão (só se ela tiver um e o campo tiver um CID válido)
  const cidSessao = sessao.arte?.cidJson.trim().replace(/^ipfs:\/\//, '');
  const outroCid = !!cidSessao && !!cidLimpo && cidOk && cidLimpo !== cidSessao;
  const dados = {
    contrato: contrato.trim() as Endereco,
    chainId: REDE.chainId,
    rpc: REDE.rpcs[0],
    explorador: REDE.explorador,
    uriPadrao: cidLimpo ? `ipfs://${cidLimpo}` : '',
    urlBase: URL_BASE,
  };

  return (
    <Modulo {...MODULOS.integracao}>
      <p>Aqui você copia um texto pronto para entregar a uma IA de sua escolha.</p>
      <p>Ela usa esse texto para ligar o seu certificado ao sistema que a equipe está montando, guiando vocês passo a passo.</p>

      <Campo rotulo="Endereço do contrato (começa com 0x)" value={contrato} onChange={(e) => setContrato(e.target.value)} placeholder="0x…"
        ajuda={contrato.trim() ? undefined : 'Você encontra esse endereço no assistente, depois de publicar o contrato.'} />
      {contrato.trim() && !formatoOk && <Aviso tipo="erro">Endereço inválido: use 0x seguido de 40 letras e números.</Aviso>}
      {erroDigitacao && <Aviso tipo="erro">Endereço com erro de digitação, confira.</Aviso>}
      {(outroContrato || outroCid) && (
        <Aviso tipo="info">
          {outroContrato && <p>Este não é o contrato da sua sessão.</p>}
          {outroCid && <p>Este não é o código (CID) do certificado da sua sessão.</p>}
          <p><Botao onClick={() => { if (outroContrato) setContrato(sessao.contrato ?? ''); if (outroCid) setCid(sessao.arte?.cidJson ?? ''); }}>Usar o da sessão</Botao></p>
        </Aviso>
      )}

      <Campo rotulo="Código (CID) do JSON do certificado (opcional)" value={cid} onChange={(e) => setCid(e.target.value)} placeholder="bafy…" />
      {!cidOk && <Aviso tipo="erro">CID inválido: confira o código copiado.</Aviso>}

      {VERSOES.map(({ v, titulo }) => {
        const texto = valido && cidOk ? gerarPrompt(dados, v) : '';
        return (
          <section key={v} className="integ-versao">
            <h2>{titulo}</h2>
            <pre className="integ-texto" aria-label={`Texto: ${titulo}`}>
              {texto || 'Preencha um endereço de contrato válido para ver o texto.'}
            </pre>
            <Botao variante={v === 'mostrar' ? 'principal' : 'secundario'} disabled={!valido || !cidOk} onClick={async () => { const ok = await copiar(texto); setCopiado(ok ? v : null); setFalhou(ok ? null : v); }}>
              {copiado === v ? 'copiado!' : 'Copiar'}
            </Botao>
            {falhou === v && <Aviso tipo="erro">Não consegui copiar: selecione o texto e use Ctrl+C</Aviso>}
          </section>
        );
      })}
    </Modulo>
  );
}
