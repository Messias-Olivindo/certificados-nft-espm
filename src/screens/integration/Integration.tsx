import { useState } from 'react';
import { isAddress } from 'viem';
import { useSearchParams } from 'react-router-dom';
import { NETWORK } from '../../chain/network';
import type { Address } from '../../contracts/types';
import { URL_BASE } from '../../prompt/constants';
import { CID_VALID } from '../../prompt/cid';
import { generatePrompt, type PromptVersion } from '../../prompt/generatePrompt';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { Module } from '../../ui/Module';
import { useSession } from '../../session/useSession';
import { MODULES } from '../home/modules';
import './Integration.css';

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
// minúsculo ou maiúsculo puro não tem checksum; caixa mista precisa bater (EIP-55)
const withoutChecksum = (c: string) => c.slice(2) === c.slice(2).toLowerCase() || c.slice(2) === c.slice(2).toUpperCase();

// true só se a cópia realmente aconteceu
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fallback: seleção + execCommand
    const t = document.createElement('textarea');
    t.value = text;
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

const VERSIONS: { v: PromptVersion; titulo: string }[] = [
  { v: 'mostrar', titulo: 'Mostrar e verificar' },
  { v: 'emitir', titulo: 'Mostrar, verificar e emitir pela MetaMask' },
];

export function Integration() {
  const [q] = useSearchParams();
  const [session] = useSession();
  // A URL ganha da Sessão; o aluno pode editar os dois campos depois.
  const [contract, setContract] = useState(q.get('contrato') || session.contrato || '');
  const [cid, setCid] = useState(q.get('cid') || session.arte?.cidJson || '');
  const [copied, setCopied] = useState<PromptVersion | null>(null);
  const [failed, setFailed] = useState<PromptVersion | null>(null);

  const formatOk = ADDRESS.test(contract.trim());
  const valid = formatOk && (withoutChecksum(contract.trim()) || isAddress(contract.trim(), { strict: true }));
  const errorTyping = formatOk && !valid;
  // a URL vence ao abrir, mas não em silêncio: avisa quando o endereço digitado não é o da Sessão
  const otherContract = !!session.contrato && formatOk && contract.trim().toLowerCase() !== session.contrato.toLowerCase();
  const cidClean = cid.trim().replace(/^ipfs:\/\//, '');
  const cidOk = !cidClean || CID_VALID.test(cidClean);
  // o CID do link também vai para o safeMint do prompt: avisa quando difere do da Sessão (só se ela tiver um e o campo tiver um CID válido)
  const cidSession = session.arte?.cidJson.trim().replace(/^ipfs:\/\//, '');
  const otherCid = !!cidSession && !!cidClean && cidOk && cidClean !== cidSession;
  const data = {
    contrato: contract.trim() as Address,
    chainId: NETWORK.chainId,
    rpc: NETWORK.rpcs[0],
    explorador: NETWORK.explorador,
    uriPadrao: cidClean ? `ipfs://${cidClean}` : '',
    urlBase: URL_BASE,
  };

  return (
    <Module {...MODULES.integracao}>
      <p>Aqui você copia um texto pronto para entregar a uma IA de sua escolha.</p>
      <p>Ela usa esse texto para ligar o seu certificado ao sistema que a equipe está montando, guiando vocês passo a passo.</p>

      <Field label="Endereço do contrato (começa com 0x)" value={contract} onChange={(e) => setContract(e.target.value)} placeholder="0x…"
        help={contract.trim() ? undefined : 'Você encontra esse endereço no assistente, depois de publicar o contrato.'} />
      {contract.trim() && !formatOk && <Notice type="erro">Endereço inválido: use 0x seguido de 40 letras e números.</Notice>}
      {errorTyping && <Notice type="erro">Endereço com erro de digitação, confira.</Notice>}
      {(otherContract || otherCid) && (
        <Notice type="info">
          {otherContract && <p>Este não é o contrato da sua sessão.</p>}
          {otherCid && <p>Este não é o código (CID) do certificado da sua sessão.</p>}
          <p><Button onClick={() => { if (otherContract) setContract(session.contrato ?? ''); if (otherCid) setCid(session.arte?.cidJson ?? ''); }}>Usar o da sessão</Button></p>
        </Notice>
      )}

      <Field label="Código (CID) do JSON do certificado (opcional)" value={cid} onChange={(e) => setCid(e.target.value)} placeholder="bafy…" />
      {!cidOk && <Notice type="erro">CID inválido: confira o código copiado.</Notice>}

      {VERSIONS.map(({ v, titulo: title }) => {
        const text = valid && cidOk ? generatePrompt(data, v) : '';
        return (
          <section key={v} className="integ-versao">
            <h2>{title}</h2>
            <pre className="integ-texto" aria-label={`Texto: ${title}`}>
              {text || 'Preencha um endereço de contrato válido para ver o texto.'}
            </pre>
            <Button variant={v === 'mostrar' ? 'principal' : 'secundario'} disabled={!valid || !cidOk} onClick={async () => { const ok = await copy(text); setCopied(ok ? v : null); setFailed(ok ? null : v); }}>
              {copied === v ? 'copiado!' : 'Copiar'}
            </Button>
            {failed === v && <Notice type="erro">Não consegui copiar: selecione o texto e use Ctrl+C</Notice>}
          </section>
        );
      })}
    </Module>
  );
}
