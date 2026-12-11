import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';

function Codigo({ rotulo, valor }: { rotulo: string; valor: string }) {
  const [aviso, setAviso] = useState('');
  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setAviso('Copiado');
    } catch {
      setAviso('Não consegui copiar. Copie à mão: selecione o código acima.');
    }
  }
  return (
    <div className="criar-codigo">
      <strong>{rotulo}</strong>
      <code className="criar-codigo-valor">{valor}</code>
      <Botao aria-label={`Copiar ${rotulo.toLowerCase()}`} onClick={() => void copiar()}>Copiar</Botao>
      <span role="status" aria-live="polite" className="criar-nota">{aviso}</span>
    </div>
  );
}

const Proximo = () => <p><Link className="botao" to="/publicar">Próximo: publicar o contrato</Link></p>;

// Envio feito agora, nesta visita.
export function Resultado({ cidArte, cidJson }: { cidArte: string; cidJson: string }) {
  return (
    <>
      <Aviso tipo="ok">Pronto! Guarde estes códigos: não precisa enviar de novo.</Aviso>
      <Codigo rotulo="Código da arte" valor={cidArte} />
      <Codigo rotulo="Código do certificado" valor={cidJson} />
      <Proximo />
    </>
  );
}

// Envio de uma visita anterior, guardado na Sessão (sobrevive a recarregar a página).
export function CodigosGuardados({ cidArte, cidJson }: { cidArte: string; cidJson: string }) {
  return (
    <section aria-labelledby="criar-guardados">
      <h3 id="criar-guardados">Códigos já guardados neste computador</h3>
      <Aviso tipo="info">
        Você já enviou antes. Enviar de novo cria códigos novos e gasta mais uma cota do envio da turma. Só envie de novo se mudou a arte ou as informações.
      </Aviso>
      <Codigo rotulo="Código da arte" valor={cidArte} />
      <Codigo rotulo="Código do certificado" valor={cidJson} />
      <Proximo />
    </section>
  );
}
