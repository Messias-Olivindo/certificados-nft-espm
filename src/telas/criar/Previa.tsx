import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { Campo } from '../../contracts/certificado';
import { Aviso } from '../../ui/Aviso';
import type { ResultadoPrevia } from './montarPrevia';

interface Props {
  previa: ResultadoPrevia;
  campos: Campo[];
  selecionado: string | null;
  travado: boolean; // envio em curso: as alças desabilitam
  onSelecionar: (id: string) => void;
  onMover: (id: string, x: number, y: number) => void;
}

const ROLAGEM = new Set(['Home', 'End', 'PageUp', 'PageDown']);
const limitar = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10; // 0-100, 1 casa

// Prévia = o mesmo montarSvg do servidor, mostrada como <img> (a arte não executa script). As alças ficam por cima.
export function Previa({ previa, campos, selecionado, travado, onSelecionar, onMover }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const arrastando = useRef<string | null>(null);

  // arrasto em curso quando o envio começa: solta já, senão ele acorda no primeiro movimento depois da resposta
  useEffect(() => { if (travado) arrastando.current = null; }, [travado]);

  function mover(id: string, e: PointerEvent) {
    const r = caixa.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return;
    onMover(id, limitar(((e.clientX - r.left) / r.width) * 100), limitar(((e.clientY - r.top) / r.height) * 100));
  }

  function soltar() {
    arrastando.current = null;
  }

  function aoTeclar(c: Campo, e: KeyboardEvent) {
    const passo = e.shiftKey ? 5 : 1;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
    if (ROLAGEM.has(e.key)) e.preventDefault(); // não rolam a página com a alça focada
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault(); // as setas movem o campo, não rolam a página
    onMover(c.id, limitar(c.x + d[0]), limitar(c.y + d[1]));
  }

  return (
    <div className="criar-previa">
      {'erro' in previa ? (
        <Aviso tipo="erro" proximoPasso="escolha a imagem de novo.">{previa.erro}</Aviso>
      ) : (
        <div className="criar-previa-caixa" ref={caixa}>
          <img
            className="criar-previa-img"
            alt="Prévia do certificado"
            draggable={false}
            src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(previa.svg)}
          />
          {campos.filter((c) => c.naImagem).map((c) => (
            <button
              key={c.id}
              type="button"
              className={'criar-alca' + (c.id === selecionado ? ' criar-alca-ativa' : '')}
              style={{ left: `${c.x}%`, top: `${c.y}%` }}
              aria-label={`Mover: ${c.rotulo}, x ${Math.round(c.x)}%, y ${Math.round(c.y)}%`}
              onFocus={() => onSelecionar(c.id)}
              onKeyDown={(e) => aoTeclar(c, e)}
              onPointerDown={(e) => {
                if (e.currentTarget.matches(':disabled')) return; // o Chrome entrega ponteiro a botão desabilitado (envio em curso)
                onSelecionar(c.id);
                arrastando.current = c.id;
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sem captura, o movimento segue pela alça */ }
              }}
              onPointerMove={(e) => {
                if (arrastando.current !== c.id) return;
                // arrasto começado antes do envio: o botão desabilitou, mas a captura do ponteiro continua entregando eventos; solta o arrasto
                if (e.currentTarget.matches(':disabled')) { arrastando.current = null; return; }
                mover(c.id, e);
              }}
              onPointerUp={soltar}
              onPointerCancel={soltar}
            >
              <span aria-hidden="true">✥</span>
            </button>
          ))}
        </div>
      )}
      <p className="criar-nota">A letra pode variar um pouco na MetaMask e no Etherscan; a posição não muda.</p>
      <p className="criar-nota">Arraste a alça ✥ sobre a imagem, ou use as setas do teclado (Shift move mais rápido).</p>
    </div>
  );
}
