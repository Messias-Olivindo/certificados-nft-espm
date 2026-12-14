import { useId, type InputHTMLAttributes } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  help?: string;
  error?: string;
}

// Rótulo + campo + ajuda + erro, ligados por label/htmlFor e aria-describedby.
export function Field({ label, help, error, ...rest }: Props) {
  const id = useId();
  const idHelp = `${id}-ajuda`;
  const idError = `${id}-erro`;
  const describedBy = [help && idHelp, error && idError].filter(Boolean).join(' ') || undefined;
  return (
    <div className="ui-campo">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={describedBy} aria-invalid={error ? true : undefined} {...rest} />
      {help && <p id={idHelp} className="ui-campo-ajuda">{help}</p>}
      {error && <p id={idError} className="ui-campo-erro">{error}</p>}
    </div>
  );
}
