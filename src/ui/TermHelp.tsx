const TERMS = {
  cid: {
    nome: 'CID',
    texto: 'O CID é o endereço de um arquivo guardado na internet de forma permanente (a rede IPFS). É um código longo, que costuma começar com "bafy" ou "Qm". Quem tem o CID abre sempre o mesmo arquivo.',
  },
  contrato: {
    nome: 'contrato',
    texto: 'O contrato é um pequeno programa que fica guardado na rede Sepolia. É ele que registra quem recebeu o seu certificado. Você publica o contrato uma vez só e usa ele para entregar todos os certificados.',
  },
  sepolia: {
    nome: 'Sepolia',
    texto: 'A Sepolia é uma rede de testes da Ethereum. Funciona como a rede de verdade, mas o dinheiro dela não vale nada. Por isso dá para aprender e errar sem perder dinheiro.',
  },
  metamask: {
    nome: 'MetaMask',
    texto: 'A MetaMask é a carteira que você instala no navegador. Ela guarda a sua conta e sempre pergunta se você aceita antes de fazer qualquer coisa.',
  },
} as const;

export function TermHelp({ termo: term }: { termo: keyof typeof TERMS }) {
  const { nome: name, texto: text } = TERMS[term];
  return (
    <details
      className="ui-ajuda"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !e.currentTarget.open) return;
        e.currentTarget.open = false;
        e.currentTarget.querySelector('summary')?.focus(); // o foco não pode sumir junto com o texto
      }}
    >
      <summary>o que é isso?<span className="ui-oculto"> ({name})</span></summary>
      <p>{text}</p>
    </details>
  );
}
