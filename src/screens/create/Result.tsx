import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';

function Code({ rotulo: label, valor: value }: { rotulo: string; valor: string }) {
  const [notice, setNotice] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Copiado');
    } catch {
      setNotice('Não consegui copiar. Copie à mão: selecione o código acima.');
    }
  }
  return (
    <div className="criar-codigo">
      <strong>{label}</strong>
      <code className="criar-codigo-valor">{value}</code>
      <Button aria-label={`Copiar ${label.toLowerCase()}`} onClick={() => void copy()}>Copiar</Button>
      <span role="status" aria-live="polite" className="criar-nota">{notice}</span>
    </div>
  );
}

const Next = () => <p><Link className="botao" to="/publicar">Próximo: publicar o contrato</Link></p>;

// Envio feito agora, nesta visita.
export function Result({ cidArte: cidArtwork, cidJson }: { cidArte: string; cidJson: string }) {
  return (
    <>
      <Notice type="ok">Pronto! Guarde estes códigos: não precisa enviar de novo.</Notice>
      <Code rotulo="Código da arte" valor={cidArtwork} />
      <Code rotulo="Código do certificado" valor={cidJson} />
      <Next />
    </>
  );
}

// Envio de uma visita anterior, guardado na Sessão (sobrevive a recarregar a página).
export function SavedCodes({ cidArte: cidArtwork, cidJson }: { cidArte: string; cidJson: string }) {
  return (
    <section aria-labelledby="criar-guardados">
      <h3 id="criar-guardados">Códigos já guardados neste computador</h3>
      <Notice type="info">
        Você já enviou antes. Enviar de novo cria códigos novos e gasta mais uma cota do envio da turma. Só envie de novo se mudou a arte ou as informações.
      </Notice>
      <Code rotulo="Código da arte" valor={cidArtwork} />
      <Code rotulo="Código do certificado" valor={cidJson} />
      <Next />
    </section>
  );
}
