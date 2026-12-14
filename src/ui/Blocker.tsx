import { useId, type ReactNode } from 'react';

// Passo bloqueado: diz o que falta e dá UMA ação para destravar.
export function Blocker({ title, text, action }: { title: string; text: string; action: ReactNode }) {
  const id = useId();
  return (
    <section className="ui-bloqueio" role="note" aria-labelledby={id}>
      <p id={id} className="ui-bloqueio-t">{title}</p>
      <p>{text}</p>
      <p>{action}</p>
    </section>
  );
}
