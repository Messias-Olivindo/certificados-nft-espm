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

export function Resultado({ cidArte, cidJson }: { cidArte: string; cidJson: string }) {
  return (
    <>
      <Aviso tipo="ok">Pronto! Guarde estes códigos: não precisa enviar de novo.</Aviso>
      <Codigo rotulo="Código da arte" valor={cidArte} />
      <Codigo rotulo="Código do certificado" valor={cidJson} />
      <p><Link className="botao" to="/publicar">Próximo: publicar o contrato</Link></p>
    </>
  );
}
