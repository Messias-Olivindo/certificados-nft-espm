import type { ReactNode } from 'react';

interface Props {
  type: 'info' | 'erro' | 'ok';
  children: ReactNode;
  nextStep?: ReactNode;
}

export function Notice({ type, children, nextStep }: Props) {
  return (
    <div className={`ui-aviso ui-aviso-${type}`} role={type === 'erro' ? 'alert' : 'status'}>
      {children}
      {nextStep && <p>Próximo passo: {nextStep}</p>}
    </div>
  );
}
