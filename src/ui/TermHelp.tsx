import { useEffect, useId, useRef, useState } from 'react';

const TERMS = {
  cid: {
    nome: 'CID',
    pergunta: 'O que é um CID?',
    texto: 'O CID é o endereço de um arquivo guardado na internet de forma permanente (a rede IPFS). É um código longo, que costuma começar com "bafy" ou "Qm". Quem tem o CID abre sempre o mesmo arquivo.',
  },
  contrato: {
    nome: 'contrato',
    pergunta: 'O que é um contrato?',
    texto: 'O contrato é um pequeno programa que fica guardado na rede Sepolia. É ele que registra quem recebeu o seu certificado. Você publica o contrato uma vez só e usa ele para entregar todos os certificados.',
  },
  sepolia: {
    nome: 'Sepolia',
    pergunta: 'O que é a Sepolia?',
    texto: 'A Sepolia é uma rede de testes da Ethereum. Funciona como a rede de verdade, mas o dinheiro dela não vale nada. Por isso dá para aprender e errar sem perder dinheiro.',
  },
  metamask: {
    nome: 'MetaMask',
    pergunta: 'O que é a MetaMask?',
    texto: 'A MetaMask é a carteira que você instala no navegador. Ela guarda a sua conta e sempre pergunta se você aceita antes de fazer qualquer coisa.',
  },
} as const;

let closeOpen: (() => void) | null = null; // só um cartão aberto por vez

// `label`: o termo já está na frase e o "?" fica colado a ele (nome acessível "O que é <termo>?").
// Sem `label`: o botão fica solto e o texto visível é a pergunta ("O que é um contrato?"); `pergunta` troca esse texto.
export function TermHelp({ termo: term, label, pergunta }: { termo: keyof typeof TERMS; label?: string; pergunta?: string }) {
  const { nome: name, texto: text, pergunta: defaultAsk } = TERMS[term];
  const ask = pergunta ?? defaultAsk;
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const button = () => root.current?.querySelector<HTMLButtonElement>('.ui-ajuda-btn');
  const close = () => setOpen(false);
  function toggle() {
    const r = button()?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 10, left: Math.max(16, Math.min(r.left, window.innerWidth - 24 * 16 - 16)) }); // fixo na tela: o painel da carteira não corta o cartão
    setOpen(!open);
  }
  function dismiss() { close(); button()?.focus(); } // o foco não pode sumir junto com o cartão
  useEffect(() => {
    if (!open) return;
    closeOpen?.();
    closeOpen = close;
    const outside = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) close(); };
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') dismiss(); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', onEsc);
      if (closeOpen === close) closeOpen = null;
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- close/dismiss só usam setOpen e refs
  return (
    <span className="ui-ajuda" ref={root}>
      {label && <span className="ui-ajuda-termo">{label}</span>}
      <button type="button" className={'ui-ajuda-btn' + (label ? '' : ' ui-ajuda-solo')} aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label ? `O que é ${name}?` : undefined} onClick={toggle}>
        <span aria-hidden="true" className="ui-ajuda-i">?</span>
        {!label && ask}
      </button>
      {open && (
        <span id={id} role="note" className="ui-ajuda-pop" style={pos}>
          <strong>{name}</strong>
          <span>{text}</span>
          <button type="button" className="ui-ajuda-ok" onClick={dismiss}>Entendi</button>
        </span>
      )}
    </span>
  );
}
