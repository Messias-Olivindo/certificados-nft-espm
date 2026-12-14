import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useParams, useSearchParams } from 'react-router-dom';
import { chain } from '../../chain';
import { NETWORK } from '../../chain/network';
import type { Address, TokenInfo } from '../../contracts/types';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { fetchJson } from './fetchJson';
import { ARTWORK_EMBED_MAX, abbreviate, contractValid, decideImage, idValid, normalize, snippetIframe, urlCanonical, type View } from './derive';
import './public.css';

type State<T> = { s: 'carregando' } | { s: 'erro'; motivo: string } | { s: 'ok'; v: T };

// true só se uma das duas vias copiou de verdade (execCommand devolve false quando falha)
async function copy(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* cai no fallback */ }
  const a = document.createElement('textarea');
  a.value = t; a.style.position = 'fixed'; a.style.opacity = '0';
  document.body.appendChild(a); a.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { a.remove(); }
}

function ButtonCopy({ texto: text, rotulo: label }: { texto: string; rotulo: string }) {
  const [state, setState] = useState<'inicial' | 'feito' | 'falhou'>('inicial');
  return (
    <>
      <Button onClick={() => { void copy(text).then(ok => setState(ok ? 'feito' : 'falhou')); }}>
        {state === 'feito' ? 'copiado!' : label}
      </Button>
      {state === 'falhou' && (
        <div className="copia-falhou">
          <Notice type="erro">Não consegui copiar. Selecione o texto abaixo e use Ctrl+C (no celular, segure o dedo sobre o texto).</Notice>
          <textarea readOnly rows={3} value={text} aria-label={`Texto para copiar: ${label}`} autoFocus
            ref={e => e?.select()} onFocus={e => e.currentTarget.select()} />
        </div>
      )}
    </>
  );
}

function Badge({ contrato: contract }: { contrato: Address }) {
  const [r, setR] = useState<boolean | 'erro' | null>(null);
  useEffect(() => {
    let live = true;
    chain.reconhecido(contract).then(v => live && setR(v === true), () => live && setR('erro'));
    return () => { live = false; };
  }, [contract]);
  if (r === null) return <p className="selo">verificando…</p>;
  if (r === true) return (
    <>
      <p className="selo verde">✓ contrato de certificado reconhecido · registrado na {NETWORK.nome}</p>
      <p className="selo-aviso">Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.</p>
    </>
  );
  return (
    <p className="selo amarelo">
      {r === 'erro' ? 'Não foi possível verificar o contrato agora.' : 'Contrato não reconhecido por este site: confira no Etherscan.'}{' '}
      <a className="botao botao-discreto" href={chain.linkExplorador(contract, 'address')} target="_blank" rel="noopener noreferrer">Ver no Etherscan</a>
    </p>
  );
}

function Qr({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: 240 }).then(d => live && setSrc(d), () => {});
    return () => { live = false; };
  }, [url]);
  return src ? <img className="qr" src={src} width={240} height={240} alt={`QR code que abre este certificado: ${url}`} /> : null;
}

const MSG_META = {
  esquema: 'Endereço do metadado não suportado.',
  grande: 'Metadado grande demais.',
  rede: 'Não foi possível abrir o metadado agora.',
} as const;

// Tenta um gateway por vez; só quando todos falham mostra o aviso.
function Artwork({ srcs, alt, embed }: { srcs: string[]; alt: string; embed: boolean }) {
  const [i, setI] = useState(0);
  if (i >= srcs.length) return <Notice type="info">Não foi possível carregar a imagem agora.</Notice>;
  const style = embed ? { maxHeight: `${ARTWORK_EMBED_MAX}px`, width: 'auto', maxWidth: '100%', margin: '0 auto', objectFit: 'contain' as const } : undefined;
  return <img className="arte" style={style} src={srcs[i]} alt={alt} referrerPolicy="no-referrer" onError={() => setI(i + 1)} />;
}

function CertificateCard({ token, embed, contrato: contract, id }: { token: TokenInfo; embed: boolean; contrato: Address; id: string }) {
  const [attempt, setAttempt] = useState(0);
  const [meta, setMeta] = useState<State<View>>({ s: 'carregando' });
  useEffect(() => {
    let live = true;
    fetchJson(token.tokenURI).then(r => {
      if (!live) return;
      setMeta(r.ok ? { s: 'ok', v: normalize(r.json) } : { s: 'erro', motivo: r.motivo });
    });
    return () => { live = false; };
  }, [token.tokenURI, attempt]);

  const v = meta.s === 'ok' ? meta.v : null;
  const img = v ? decideImage(v.image, NETWORK.gatewaysIpfs) : null;
  const url = urlCanonical(contract, id);

  return (
    <article className="cartao">
      {meta.s === 'carregando' && <p role="status">Carregando o certificado…</p>}
      {meta.s === 'erro' && (
        <Notice type="erro">
          <p>{MSG_META[meta.motivo as keyof typeof MSG_META]}</p>
          {meta.motivo === 'rede' && <Button onClick={() => { setMeta({ s: 'carregando' }); setAttempt(t => t + 1); }}>Tentar de novo</Button>}
        </Notice>
      )}
      {img?.tipo === 'ipfs' && <Artwork key={img.srcs.join('|')} srcs={img.srcs} alt={v?.name ?? 'Certificado'} embed={embed} />}
      {img?.tipo === 'fora' && <Notice type="info">Imagem fora do IPFS, não carregada: <span className="url">{img.url}</span></Notice>}
      {img?.tipo === 'sem-gateway' && <Notice type="info">Não foi possível carregar a imagem agora (nenhum endereço de IPFS configurado).</Notice>}
      {v?.name && <h1>{v.name}</h1>}
      {!embed && v?.description && <p className="desc">{v.description}</p>}
      {!embed && v && v.attributes.length > 0 && (
        <dl className="attrs">
          {v.attributes.map((a, i) => <div key={i}><dt>{a.trait_type}</dt><dd>{a.value}</dd></div>)}
        </dl>
      )}
      <div className="dono-linha">
        <p className="dono">Dono: {embed ? abbreviate(token.dono) : <><span className="completo">{token.dono}</span> ({abbreviate(token.dono)})</>}</p>
        {token.locked && <p className="intransf">intransferível</p>}
      </div>
      <Badge contrato={contract} />
      {!embed && (
        <section className="compartilhar">
          <Qr url={url} />
          <p className="url">{url}</p>
          <div className="botoes">
            <ButtonCopy texto={url} rotulo="Copiar link" />
            <ButtonCopy texto={snippetIframe(contract, id)} rotulo="Copiar trecho" />
          </div>
        </section>
      )}
    </article>
  );
}

function Reading({ contrato: contract, id, embed }: { contrato: Address; id: string; embed: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const [st, setSt] = useState<State<TokenInfo | null>>({ s: 'carregando' });
  useEffect(() => {
    let live = true;
    chain.lerToken(contract, BigInt(id)).then(
      v => live && setSt({ s: 'ok', v }),
      () => live && setSt({ s: 'erro', motivo: 'rede' }),
    );
    return () => { live = false; };
  }, [contract, id, attempt]);

  if (st.s === 'carregando') return <p role="status">Carregando…</p>;
  if (st.s === 'erro') return (
    <Notice type="erro">
      <p>Não foi possível ler o certificado agora. Verifique a internet.</p>
      <Button onClick={() => { setSt({ s: 'carregando' }); setAttempt(t => t + 1); }}>Tentar de novo</Button>
    </Notice>
  );
  if (st.v === null) return <Notice type="erro">Este certificado não existe (contrato {contract}, número {id}).</Notice>;
  return <CertificateCard token={st.v} embed={embed} contrato={contract} id={id} />;
}

export function PublicPage() {
  const { contrato: contract = '', id = '' } = useParams();
  const [qs] = useSearchParams();
  const embed = qs.get('embed') === '1';
  const valid = contractValid(contract) && idValid(id);
  return (
    <main className={embed ? 'pagina embed' : 'pagina'}>
      {!embed && <header className="topo">Certificado digital</header>}
      {valid
        ? <Reading contrato={contract as Address} id={id} embed={embed} />
        : <Notice type="erro">Link inválido: confira o endereço do certificado.</Notice>}
    </main>
  );
}
