import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useParams, useSearchParams } from 'react-router-dom';
import { cadeia } from '../../cadeia';
import { REDE } from '../../cadeia/rede';
import type { Endereco, TokenInfo } from '../../contracts/tipos';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { buscarJson } from './buscarJson';
import { ARTE_EMBED_MAX, abreviar, contratoValido, decidirImagem, idValido, normalizar, trechoIframe, urlCanonica, type Visao } from './derivar';
import './publica.css';

type Estado<T> = { s: 'carregando' } | { s: 'erro'; motivo: string } | { s: 'ok'; v: T };

// true só se uma das duas vias copiou de verdade (execCommand devolve false quando falha)
async function copiar(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* cai no fallback */ }
  const a = document.createElement('textarea');
  a.value = t; a.style.position = 'fixed'; a.style.opacity = '0';
  document.body.appendChild(a); a.select();
  try { return document.execCommand('copy'); } catch { return false; } finally { a.remove(); }
}

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [estado, setEstado] = useState<'inicial' | 'feito' | 'falhou'>('inicial');
  return (
    <>
      <Botao onClick={() => { void copiar(texto).then(ok => setEstado(ok ? 'feito' : 'falhou')); }}>
        {estado === 'feito' ? 'copiado!' : rotulo}
      </Botao>
      {estado === 'falhou' && (
        <div className="copia-falhou">
          <Aviso tipo="erro">Não consegui copiar. Selecione o texto abaixo e use Ctrl+C (no celular, segure o dedo sobre o texto).</Aviso>
          <textarea readOnly rows={3} value={texto} aria-label={`Texto para copiar: ${rotulo}`} autoFocus
            ref={e => e?.select()} onFocus={e => e.currentTarget.select()} />
        </div>
      )}
    </>
  );
}

function Selo({ contrato }: { contrato: Endereco }) {
  const [r, setR] = useState<boolean | 'erro' | null>(null);
  useEffect(() => {
    let vivo = true;
    cadeia.reconhecido(contrato).then(v => vivo && setR(v === true), () => vivo && setR('erro'));
    return () => { vivo = false; };
  }, [contrato]);
  if (r === null) return <p className="selo">verificando…</p>;
  if (r === true) return (
    <>
      <p className="selo verde">✓ contrato de certificado reconhecido · registrado na {REDE.nome}</p>
      <p className="selo-aviso">Este selo confere só o código do contrato. Qualquer pessoa pode publicar o mesmo contrato: confirme com a equipe emissora que este endereço é dela.</p>
    </>
  );
  return (
    <p className="selo amarelo">
      {r === 'erro' ? 'Não foi possível verificar o contrato agora.' : 'Contrato não reconhecido por este site: confira no Etherscan.'}{' '}
      <a className="botao botao-discreto" href={cadeia.linkExplorador(contrato, 'address')} target="_blank" rel="noopener noreferrer">Ver no Etherscan</a>
    </p>
  );
}

function Qr({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(url, { margin: 1, width: 240 }).then(d => vivo && setSrc(d), () => {});
    return () => { vivo = false; };
  }, [url]);
  return src ? <img className="qr" src={src} width={240} height={240} alt={`QR code que abre este certificado: ${url}`} /> : null;
}

const MSG_META = {
  esquema: 'Endereço do metadado não suportado.',
  grande: 'Metadado grande demais.',
  rede: 'Não foi possível abrir o metadado agora.',
} as const;

// Tenta um gateway por vez; só quando todos falham mostra o aviso.
function Arte({ srcs, alt, embed }: { srcs: string[]; alt: string; embed: boolean }) {
  const [i, setI] = useState(0);
  if (i >= srcs.length) return <Aviso tipo="info">Não foi possível carregar a imagem agora.</Aviso>;
  const estilo = embed ? { maxHeight: `${ARTE_EMBED_MAX}px`, width: 'auto', maxWidth: '100%', margin: '0 auto', objectFit: 'contain' as const } : undefined;
  return <img className="arte" style={estilo} src={srcs[i]} alt={alt} referrerPolicy="no-referrer" onError={() => setI(i + 1)} />;
}

function Cartao({ token, embed, contrato, id }: { token: TokenInfo; embed: boolean; contrato: Endereco; id: string }) {
  const [tentativa, setTentativa] = useState(0);
  const [meta, setMeta] = useState<Estado<Visao>>({ s: 'carregando' });
  useEffect(() => {
    let vivo = true;
    buscarJson(token.tokenURI).then(r => {
      if (!vivo) return;
      setMeta(r.ok ? { s: 'ok', v: normalizar(r.json) } : { s: 'erro', motivo: r.motivo });
    });
    return () => { vivo = false; };
  }, [token.tokenURI, tentativa]);

  const v = meta.s === 'ok' ? meta.v : null;
  const img = v ? decidirImagem(v.image, REDE.gatewaysIpfs) : null;
  const url = urlCanonica(contrato, id);

  return (
    <article className="cartao">
      {meta.s === 'carregando' && <p role="status">Carregando o certificado…</p>}
      {meta.s === 'erro' && (
        <Aviso tipo="erro">
          <p>{MSG_META[meta.motivo as keyof typeof MSG_META]}</p>
          {meta.motivo === 'rede' && <Botao onClick={() => { setMeta({ s: 'carregando' }); setTentativa(t => t + 1); }}>Tentar de novo</Botao>}
        </Aviso>
      )}
      {img?.tipo === 'ipfs' && <Arte key={img.srcs.join('|')} srcs={img.srcs} alt={v?.name ?? 'Certificado'} embed={embed} />}
      {img?.tipo === 'fora' && <Aviso tipo="info">Imagem fora do IPFS, não carregada: <span className="url">{img.url}</span></Aviso>}
      {img?.tipo === 'sem-gateway' && <Aviso tipo="info">Não foi possível carregar a imagem agora (nenhum endereço de IPFS configurado).</Aviso>}
      {v?.name && <h1>{v.name}</h1>}
      {!embed && v?.description && <p className="desc">{v.description}</p>}
      {!embed && v && v.attributes.length > 0 && (
        <dl className="attrs">
          {v.attributes.map((a, i) => <div key={i}><dt>{a.trait_type}</dt><dd>{a.value}</dd></div>)}
        </dl>
      )}
      <div className="dono-linha">
        <p className="dono">Dono: {embed ? abreviar(token.dono) : <><span className="completo">{token.dono}</span> ({abreviar(token.dono)})</>}</p>
        {token.locked && <p className="intransf">intransferível</p>}
      </div>
      <Selo contrato={contrato} />
      {!embed && (
        <section className="compartilhar">
          <Qr url={url} />
          <p className="url">{url}</p>
          <div className="botoes">
            <BotaoCopiar texto={url} rotulo="Copiar link" />
            <BotaoCopiar texto={trechoIframe(contrato, id)} rotulo="Copiar trecho" />
          </div>
        </section>
      )}
    </article>
  );
}

function Leitura({ contrato, id, embed }: { contrato: Endereco; id: string; embed: boolean }) {
  const [tentativa, setTentativa] = useState(0);
  const [st, setSt] = useState<Estado<TokenInfo | null>>({ s: 'carregando' });
  useEffect(() => {
    let vivo = true;
    cadeia.lerToken(contrato, BigInt(id)).then(
      v => vivo && setSt({ s: 'ok', v }),
      () => vivo && setSt({ s: 'erro', motivo: 'rede' }),
    );
    return () => { vivo = false; };
  }, [contrato, id, tentativa]);

  if (st.s === 'carregando') return <p role="status">Carregando…</p>;
  if (st.s === 'erro') return (
    <Aviso tipo="erro">
      <p>Não foi possível ler o certificado agora. Verifique a internet.</p>
      <Botao onClick={() => { setSt({ s: 'carregando' }); setTentativa(t => t + 1); }}>Tentar de novo</Botao>
    </Aviso>
  );
  if (st.v === null) return <Aviso tipo="erro">Este certificado não existe (contrato {contrato}, número {id}).</Aviso>;
  return <Cartao token={st.v} embed={embed} contrato={contrato} id={id} />;
}

export function PaginaPublica() {
  const { contrato = '', id = '' } = useParams();
  const [qs] = useSearchParams();
  const embed = qs.get('embed') === '1';
  const valido = contratoValido(contrato) && idValido(id);
  return (
    <main className={embed ? 'pagina embed' : 'pagina'}>
      {!embed && <header className="topo">Certificado digital</header>}
      {valido
        ? <Leitura contrato={contrato as Endereco} id={id} embed={embed} />
        : <Aviso tipo="erro">Link inválido: confira o endereço do certificado.</Aviso>}
    </main>
  );
}
