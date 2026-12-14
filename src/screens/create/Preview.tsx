import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import type { Field } from '../../contracts/certificate';
import { Notice } from '../../ui/Notice';
import type { PreviewResult } from './buildPreview';

interface Props {
  preview: PreviewResult;
  fields: Field[];
  selected: string | null;
  locked: boolean; // envio em curso: as alças desabilitam
  onSelect: (id: string) => void;
  onMover: (id: string, x: number, y: number) => void;
}

const SCROLL = new Set(['Home', 'End', 'PageUp', 'PageDown']);
const limit = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10; // 0-100, 1 casa

// Prévia = o mesmo montarSvg do servidor, mostrada como <img> (a arte não executa script). As alças ficam por cima.
export function Preview({ preview, fields, selected, locked, onSelect, onMover }: Props) {
  const checkbox = useRef<HTMLDivElement>(null);
  const dragging = useRef<string | null>(null);

  // arrasto em curso quando o envio começa: solta já, senão ele acorda no primeiro movimento depois da resposta
  useEffect(() => { if (locked) dragging.current = null; }, [locked]);

  function mover(id: string, e: PointerEvent) {
    const r = checkbox.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return;
    onMover(id, limit(((e.clientX - r.left) / r.width) * 100), limit(((e.clientY - r.top) / r.height) * 100));
  }

  function drop() {
    dragging.current = null;
  }

  function onKeypress(c: Field, e: KeyboardEvent) {
    const step = e.shiftKey ? 5 : 1;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (SCROLL.has(e.key)) e.preventDefault(); // não rolam a página com a alça focada
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault(); // as setas movem o campo, não rolam a página
    onMover(c.id, limit(c.x + d[0]), limit(c.y + d[1]));
  }

  return (
    <div className="criar-previa">
      {'erro' in preview ? (
        <Notice type="erro" nextStep="escolha a imagem de novo.">{preview.erro}</Notice>
      ) : (
        <div className="criar-previa-caixa" ref={checkbox}>
          <img
            className="criar-previa-img"
            alt="Prévia do certificado"
            draggable={false}
            src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(preview.svg)}
          />
          {fields.filter((c) => c.naImagem).map((c) => (
            <button
              key={c.id}
              type="button"
              className={'criar-alca' + (c.id === selected ? ' criar-alca-ativa' : '')}
              style={{ left: `${c.x}%`, top: `${c.y}%` }}
              aria-label={`Mover: ${c.rotulo}, x ${Math.round(c.x)}%, y ${Math.round(c.y)}%`}
              onFocus={() => onSelect(c.id)}
              onKeyDown={(e) => onKeypress(c, e)}
              onPointerDown={(e) => {
                if (e.currentTarget.matches(':disabled')) return; // o Chrome entrega ponteiro a botão desabilitado (envio em curso)
                onSelect(c.id);
                dragging.current = c.id;
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sem captura, o movimento segue pela alça */ }
              }}
              onPointerMove={(e) => {
                if (dragging.current !== c.id) return;
                // arrasto começado antes do envio: o botão desabilitou, mas a captura do ponteiro continua entregando eventos; solta o arrasto
                if (e.currentTarget.matches(':disabled')) { dragging.current = null; return; }
                mover(c.id, e);
              }}
              onPointerUp={drop}
              onPointerCancel={drop}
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
