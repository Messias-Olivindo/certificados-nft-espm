import type { Campo as CampoT, CorTexto, Tamanho } from '../../contracts/certificado';
import { LIMITES } from '../../certificado';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { novoCampo, podeAdicionar } from './padrao';

interface Props {
  campos: CampoT[];
  idTitulo: string;
  selecionado: string | null;
  invalido: { campoId?: string; texto: string } | null; // campo a destacar (dado pessoal, regra, resposta do servidor)
  claroNoClaro: ReadonlySet<string>;                    // campos de cor clara sobre o modelo claro
  onSelecionar: (id: string) => void;
  onMudar: (campos: CampoT[]) => void;
}

export function ListaCampos({ campos, idTitulo, selecionado, invalido, claroNoClaro, onSelecionar, onMudar }: Props) {
  const mudar = (id: string, parcial: Partial<CampoT>) => onMudar(campos.map((c) => (c.id === id ? { ...c, ...parcial } : c)));
  const cheio = !podeAdicionar(campos);
  return (
    <>
      <ul className="criar-campos">
        {campos.map((c) => {
          const titulo = c.id === idTitulo;
          const marcado = invalido?.campoId === c.id;
          const classes = ['criar-campo', c.id === selecionado && 'criar-campo-ativo', marcado && 'criar-campo-erro', claroNoClaro.has(c.id) && 'criar-campo-atencao'];
          return (
            <li key={c.id} className={classes.filter(Boolean).join(' ')} role="group" aria-label={`Informação: ${c.rotulo}`} onFocusCapture={() => onSelecionar(c.id)}>
              {marcado && <p className="criar-campo-motivo">{invalido?.texto}</p>}
              <Campo rotulo="Nome" value={c.rotulo} maxLength={LIMITES.rotulo} aria-invalid={marcado || undefined} onChange={(e) => mudar(c.id, { rotulo: e.target.value })} />
              <Campo
                rotulo="Conteúdo"
                value={c.valor}
                maxLength={titulo ? LIMITES.nome : LIMITES.valor}
                ajuda={titulo ? 'O título também é o nome do certificado.' : undefined}
                aria-invalid={marcado || undefined}
                onChange={(e) => mudar(c.id, { valor: e.target.value })}
              />
              <div className="criar-campo-linha">
                <label>
                  Tamanho
                  <select value={c.tamanho} onChange={(e) => mudar(c.id, { tamanho: e.target.value as Tamanho })}>
                    <option value="P">P (pequeno)</option>
                    <option value="M">M (médio)</option>
                    <option value="G">G (grande)</option>
                  </select>
                </label>
                <label>
                  Cor
                  <select value={c.cor} onChange={(e) => mudar(c.id, { cor: e.target.value as CorTexto })}>
                    <option value="escura">Escura</option>
                    <option value="clara">Clara</option>
                  </select>
                </label>
              </div>
              <div className="criar-campo-linha">
                <Botao aria-pressed={c.naImagem} aria-label={`Mostrar na imagem: ${c.rotulo}`} onClick={() => mudar(c.id, { naImagem: !c.naImagem })}>
                  <span aria-hidden="true">👁</span> {c.naImagem ? 'Na imagem' : 'Fora da imagem'}
                </Botao>
                <Botao
                  aria-label={`Apagar: ${c.rotulo}`}
                  disabled={titulo}
                  title={titulo ? 'O título é obrigatório' : undefined}
                  onClick={() => onMudar(campos.filter((x) => x.id !== c.id))}
                >
                  <span aria-hidden="true">✕</span> Apagar
                </Botao>
              </div>
              {titulo && <p className="criar-nota">O título é obrigatório: dá o nome ao certificado e não pode ser apagado.</p>}
            </li>
          );
        })}
        <li className="criar-fixo">Transferível: não <span className="criar-nota">(fixo: o certificado não pode ser passado para outra pessoa)</span></li>
      </ul>
      <Botao aria-describedby={cheio ? 'criar-limite' : undefined} disabled={cheio} onClick={() => onMudar([...campos, novoCampo(campos)])}>
        + Adicionar informação
      </Botao>
      {cheio && <p id="criar-limite" className="criar-nota">Você chegou ao limite de {LIMITES.camposMax} informações. Apague uma para adicionar outra.</p>}
    </>
  );
}
