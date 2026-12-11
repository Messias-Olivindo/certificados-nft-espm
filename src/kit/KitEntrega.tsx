import { useRef, useState } from 'react';
import type { Kit } from '../contracts/tipos';
import { Botao } from '../ui/Botao';
import { formatarKit } from './formatarKit';

export function KitEntrega({ kit }: { kit: Kit }) {
  const texto = formatarKit(kit);
  const area = useRef<HTMLTextAreaElement>(null);
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      area.current?.select(); // fallback: seleção do textarea
      if (!document.execCommand('copy')) return;
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 3000);
  }

  return (
    <div>
      <h3>Kit de entrega</h3>
      <textarea ref={area} aria-label="Kit de entrega, texto para copiar" readOnly value={texto} rows={20} style={{ width: '100%', fontFamily: 'monospace' }} onFocus={(e) => e.target.select()} />
      <p>
        <Botao variante="principal" onClick={() => void copiar()}>Copiar o kit de entrega</Botao>
        {copiado && <span role="status"> copiado!</span>}
      </p>
    </div>
  );
}
