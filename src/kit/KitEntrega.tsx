import { useRef, useState } from 'react';
import type { Kit } from '../contracts/tipos';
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
      <textarea ref={area} readOnly value={texto} rows={20} style={{ width: '100%', fontFamily: 'monospace' }} onFocus={(e) => e.target.select()} />
      <button type="button" onClick={() => void copiar()}>Copiar</button>
      {copiado && <span role="status"> copiado!</span>}
    </div>
  );
}
