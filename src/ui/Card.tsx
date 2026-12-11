import { useId, type ReactNode } from 'react';

export function Card({ titulo, children }: { titulo: string; children?: ReactNode }) {
  const id = useId();
  return (
    <section className="ui-card" aria-labelledby={id}>
      <h2 id={id}>{titulo}</h2>
      {children}
    </section>
  );
}
