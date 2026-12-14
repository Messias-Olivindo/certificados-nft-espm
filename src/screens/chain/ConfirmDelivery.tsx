import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useSession } from '../../session/useSession';
import { titleOfArtwork } from '../../session/titleOfArtwork';
import { Button } from '../../ui/Button';

interface Props {
  count: number; // vem da lista revalidada no clique do gatilho, nunca de um número guardado
  onConfirm: () => void;
  onCancel: () => void;
}

// Folha de confirmação: a entrega é permanente e a MetaMask abre uma vez por membro.
export function ConfirmDelivery({ count, onConfirm, onCancel }: Props) {
  const [session] = useSession();
  const title = titleOfArtwork(session);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>('button')?.focus(); // "Voltar": quem aperta Enter sem ler não entrega
    const onEsc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onCancel(); // no documento: vale mesmo com o foco fora dos botões
    document.addEventListener('keydown', onEsc);
    return () => { document.removeEventListener('keydown', onEsc); opener?.focus(); }; // volta ao botão que abriu (se ele estiver desabilitado, o navegador ignora)
  }, [onCancel]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Tab') { // foco preso nos dois botões da folha
      const buttons = [...dialogRef.current!.querySelectorAll('button')];
      const edge = e.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus(); }
    }
  }

  const one = count === 1;
  return (
    <div className="cadeia-folha-fundo" onClick={(e) => e.target === e.currentTarget && onCancel()} onKeyDown={onKeyDown}>
      <div ref={dialogRef} className="cadeia-folha" role="dialog" aria-modal="true" aria-labelledby="folha-titulo">
        <h2 id="folha-titulo">{one ? 'Entregar a 1 membro?' : `Entregar a ${count} membros?`}</h2>
        <p>{`${one ? 'O membro recebe' : 'Cada membro recebe'} 1 certificado com a arte "${title}". Depois de entregue, não dá para desfazer nem trocar a arte. ${one ? 'A MetaMask vai pedir 1 confirmação.' : `A MetaMask vai pedir ${count} confirmações, uma por membro.`}`}</p>
        <div className="cadeia-folha-acoes">
          <Button onClick={onCancel}>Voltar</Button>
          <Button variant="principal" onClick={onConfirm}>Entregar agora</Button>
        </div>
      </div>
    </div>
  );
}
