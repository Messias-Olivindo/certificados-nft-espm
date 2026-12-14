import { useRef, useState } from 'react';
import type { Kit } from '../contracts/types';
import { Button } from '../ui/Button';
import { formatKit } from './formatKit';

export function DeliveryKit({ kit }: { kit: Kit }) {
  const text = formatKit(kit);
  const area = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      area.current?.select(); // fallback: seleção do textarea
      if (!document.execCommand('copy')) return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  }

  return (
    <div>
      <h3>Kit de entrega</h3>
      <textarea ref={area} aria-label="Kit de entrega, texto para copiar" readOnly value={text} rows={20} style={{ width: '100%', fontFamily: 'monospace' }} onFocus={(e) => e.target.select()} />
      <p>
        <Button variant="principal" onClick={() => void copy()}>Copiar o kit de entrega</Button>
        {copied && <span role="status"> copiado!</span>}
      </p>
    </div>
  );
}
