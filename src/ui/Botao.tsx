import type { ButtonHTMLAttributes } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'principal' | 'secundario'; // principal = no máximo 1 por tela
}

export function Botao({ variante = 'secundario', type = 'button', className, ...resto }: Props) {
  const classes = ['botao', variante === 'principal' && 'botao-principal', className].filter(Boolean).join(' ');
  return <button type={type} className={classes} {...resto} />;
}
