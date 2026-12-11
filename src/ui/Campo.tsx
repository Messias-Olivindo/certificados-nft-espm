import { useId, type InputHTMLAttributes } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  rotulo: string;
  ajuda?: string;
  erro?: string;
}

// Rótulo + campo + ajuda + erro, ligados por label/htmlFor e aria-describedby.
export function Campo({ rotulo, ajuda, erro, ...resto }: Props) {
  const id = useId();
  const idAjuda = `${id}-ajuda`;
  const idErro = `${id}-erro`;
  const descritoPor = [ajuda && idAjuda, erro && idErro].filter(Boolean).join(' ') || undefined;
  return (
    <div className="ui-campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} aria-describedby={descritoPor} aria-invalid={erro ? true : undefined} {...resto} />
      {ajuda && <p id={idAjuda} className="ui-campo-ajuda">{ajuda}</p>}
      {erro && <p id={idErro} className="ui-campo-erro">{erro}</p>}
    </div>
  );
}
