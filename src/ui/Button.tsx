import type { ButtonHTMLAttributes } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'principal' | 'secundario'; // principal = no máximo 1 por tela
}

export function Button({ variant: variant = 'secundario', type = 'button', className, ...rest }: Props) {
  const classes = ['botao', variant === 'principal' && 'botao-principal', className].filter(Boolean).join(' ');
  return <button type={type} className={classes} {...rest} />;
}
