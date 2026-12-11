import type { ReactNode } from 'react';

interface Props {
  tipo: 'info' | 'erro' | 'ok';
  children: ReactNode;
  proximoPasso?: ReactNode;
}

export function Aviso({ tipo, children, proximoPasso }: Props) {
  return (
    <div className={`ui-aviso ui-aviso-${tipo}`} role={tipo === 'erro' ? 'alert' : 'status'}>
      {children}
      {proximoPasso && <p>Próximo passo: {proximoPasso}</p>}
    </div>
  );
}
