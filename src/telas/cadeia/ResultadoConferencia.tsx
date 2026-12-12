import { Aviso } from '../../ui/Aviso';
import { REDE } from '../../cadeia/rede';
import type { ConferenciaCids } from '../../contracts/tipos';
import { caixaDisponivel } from './caixaDisponivel';

export const AVISO_ERRO = 'Um certificado emitido com o código errado não pode ser corrigido: o contrato não troca o endereço nem apaga o certificado.';
const TXT = { ok: 'abriu', falhou: 'não abriu', bloqueado: 'sem resposta' } as const;

interface Props {
  conf: ConferenciaCids;
  cidArte: string;
  cidJson: string;
  caixa: boolean;
  setCaixa: (v: boolean) => void;
}

// Resultado da conferência no IPFS: o que abriu, o que não, e (se travou) a caixa "abri no celular" que libera.
export function ResultadoConferencia({ conf, cidArte, cidJson, caixa, setCaixa }: Props) {
  const bloqueado = conf.json === 'bloqueado' || conf.arte === 'bloqueado';
  const iguais = cidArte === cidJson;
  const podeCaixa = caixaDisponivel(conf, cidArte, cidJson);
  return (
    <div aria-live="polite">
      <ul>
        <li>Arquivo do certificado (JSON): {TXT[conf.json]}</li>
        <li>Arte: {TXT[conf.arte]}</li>
        <li>
          O campo image do JSON aponta para a arte:{' '}
          {conf.imageBate === null ? 'não deu para conferir' : conf.imageBate ? 'sim' : 'NÃO (o image do JSON aponta para outra arte)'}
        </li>
      </ul>
      {bloqueado && <Aviso tipo="erro">Seu gateway parece bloqueado (rede da escola?). Use o roteador do celular.</Aviso>}
      {iguais && <Aviso tipo="erro">Os dois códigos são iguais: o da arte e o das informações do certificado são arquivos diferentes.</Aviso>}
      {!iguais && conf.json === 'falhou' && (
        <Aviso tipo="erro">
          O código não abriu como arquivo de informações do certificado. Pode ser uma pasta, um código incompleto, ou o arquivo ainda não chegou aos servidores: confira o código e confira de novo em 1 minuto.
        </Aviso>
      )}
      {!iguais && conf.json === 'ok' && conf.arte === 'falhou' && <Aviso tipo="erro">A arte não abriu como imagem: confira o código da arte.</Aviso>}
      {conf.liberaEmissao ? (
        <Aviso tipo="ok">Tudo certo: JSON e arte abriram e batem.<p>{AVISO_ERRO}</p></Aviso>
      ) : (
        <Aviso tipo="erro">
          <strong>Não deu para confirmar. A emissão fica travada.</strong>
          <p><strong>{AVISO_ERRO}</strong></p>
          {conf.imageBate === false ? (
            // JSON de outra arte: abrir no celular não conserta; liberar emitiria o certificado com a arte errada para sempre
            <p><strong>O JSON aponta para outra arte: cole o par certo ou crie de novo.</strong></p>
          ) : podeCaixa && (
            <>
              <p>
                Código da arte: <code>{cidArte}</code> · código das informações: <code>{cidJson}</code>.{' '}
                <a className="cadeia-link" href={REDE.gatewaysIpfs[0] + cidArte} target="_blank" rel="noopener noreferrer">Abrir a arte</a>{' · '}
                <a className="cadeia-link" href={REDE.gatewaysIpfs[0] + cidJson} target="_blank" rel="noopener noreferrer">Abrir as informações</a>
              </p>
              <label>
                <input type="checkbox" checked={caixa} onChange={(e) => setCaixa(e.target.checked)} />{' '}
                Abri no celular: a arte aparece como imagem (não como lista de arquivos) e as informações do certificado mostram o título da equipe e image: ipfs://{cidArte}
              </label>
            </>
          )}
        </Aviso>
      )}
    </div>
  );
}
