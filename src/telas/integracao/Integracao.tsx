import { useState } from 'react';
import { isAddress } from 'viem';
import { Link, useSearchParams } from 'react-router-dom';
import { REDE } from '../../cadeia/rede';
import type { Endereco } from '../../contracts/tipos';
import { URL_BASE } from '../../prompt/constantes';
import { CID_VALIDO } from '../../prompt/cid';
import { gerarPrompt, type VersaoPrompt } from '../../prompt/gerarPrompt';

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
  const [contrato, setContrato] = useState(q.get('contrato') ?? '');
  const [cid, setCid] = useState(q.get('cid') ?? '');
  const [copiado, setCopiado] = useState<VersaoPrompt | null>(null);
  const [falhou, setFalhou] = useState<VersaoPrompt | null>(null);

  const formatoOk = ENDERECO.test(contrato.trim());
  const valido = formatoOk && (semChecksum(contrato.trim()) || isAddress(contrato.trim(), { strict: true }));
  const erroDigitacao = formatoOk && !valido;
  const cidLimpo = cid.trim().replace(/^ipfs:\/\//, '');
  const cidOk = !cidLimpo || CID_VALIDO.test(cidLimpo);
  const dados = {
    contrato: contrato.trim() as Endereco,
    chainId: REDE.chainId,
    rpc: REDE.rpcs[0],
    explorador: REDE.explorador,
    uriPadrao: cidLimpo ? `ipfs://${cidLimpo}` : '',
    urlBase: URL_BASE,
  };

  return (
    <main style={{ maxWidth: 900, margin: '0 auto', padding: 16, fontFamily: 'system-ui, sans-serif' }}>
      <p><Link to="/">← Voltar ao assistente</Link></p>
      <h1>Levar para o seu sistema</h1>
      <p>Aqui você copia um texto pronto para entregar a uma IA de sua escolha.</p>
      <p>Ela usa esse texto para ligar o seu certificado ao sistema que a equipe está montando, guiando vocês passo a passo.</p>

      <label style={{ display: 'block', marginTop: 16 }}>
        Endereço do contrato (começa com 0x)
        <input value={contrato} onChange={(e) => setContrato(e.target.value)} placeholder="0x…"
          style={{ display: 'block', width: '100%', boxSizing: 'border-box', padding: 8 }} />
      </label>
      {!contrato.trim() && <small>Você encontra esse endereço no assistente, depois de publicar o contrato.</small>}
      {contrato.trim() && !formatoOk && <p role="alert" style={{ color: '#b00020' }}>Endereço inválido: use 0x seguido de 40 letras e números.</p>}
      {erroDigitacao && <p role="alert" style={{ color: '#b00020' }}>Endereço com erro de digitação, confira.</p>}

      <label style={{ display: 'block', marginTop: 12 }}>
        Código (CID) do JSON do certificado (opcional)
        <input value={cid} onChange={(e) => setCid(e.target.value)} placeholder="bafy…"
          style={{ display: 'block', width: '100%', boxSizing: 'border-box', padding: 8 }} />
      </label>

      {!cidOk && <p role="alert" style={{ color: '#b00020' }}>CID inválido: confira o código copiado.</p>}
      {VERSOES.map(({ v, titulo }) => {
        const texto = valido && cidOk ? gerarPrompt(dados, v) : '';
        return (
          <section key={v} style={{ marginTop: 24 }}>
            <h2>{titulo}</h2>
            <pre aria-label={`Texto: ${titulo}`} style={{ maxHeight: 280, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#f4f4f4', padding: 12, borderRadius: 6 }}>
              {texto || 'Preencha um endereço de contrato válido para ver o texto.'}
            </pre>
            <button type="button" disabled={!valido || !cidOk} onClick={async () => { const ok = await copiar(texto); setCopiado(ok ? v : null); setFalhou(ok ? null : v); }}>
              {copiado === v ? 'copiado!' : 'Copiar'}
            </button>
            {falhou === v && <p role="alert" style={{ color: '#b00020' }}>Não consegui copiar: selecione o texto e use Ctrl+C</p>}
          </section>
        );
      })}
    </main>
  );
}
