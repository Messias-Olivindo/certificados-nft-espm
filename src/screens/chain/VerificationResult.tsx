import { Notice } from '../../ui/Notice';
import { NETWORK } from '../../chain/network';
import type { CidsVerification } from '../../contracts/types';
import { checkboxAvailable } from './checkboxAvailable';

export const NOTICE_ERROR = 'Um certificado emitido com o código errado não pode ser corrigido: o contrato não troca o endereço nem apaga o certificado.';
const TXT = { ok: 'abriu', falhou: 'não abriu', bloqueado: 'sem resposta' } as const;

interface Props {
  verification: CidsVerification;
  cidArtwork: string;
  cidJson: string;
  checkbox: boolean;
  setCheckbox: (v: boolean) => void;
}

// Resultado da conferência no IPFS: o que abriu, o que não, e (se travou) a caixa "abri no celular" que libera.
export function VerificationResult({ verification, cidArtwork, cidJson, checkbox, setCheckbox }: Props) {
  const blocked = verification.json === 'bloqueado' || verification.arte === 'bloqueado';
  const equal = cidArtwork === cidJson;
  const canCheckbox = checkboxAvailable(verification, cidArtwork, cidJson);
  return (
    <div aria-live="polite">
      <ul>
        <li>Arquivo do certificado (JSON): {TXT[verification.json]}</li>
        <li>Arte: {TXT[verification.arte]}</li>
        <li>
          O campo image do JSON aponta para a arte:{' '}
          {verification.imageBate === null ? 'não deu para conferir' : verification.imageBate ? 'sim' : 'NÃO (o image do JSON aponta para outra arte)'}
        </li>
      </ul>
      {blocked && <Notice type="erro">Seu gateway parece bloqueado (rede da escola?). Use o roteador do celular.</Notice>}
      {equal && <Notice type="erro">Os dois códigos são iguais: o da arte e o das informações do certificado são arquivos diferentes.</Notice>}
      {!equal && verification.json === 'falhou' && (
        <Notice type="erro">
          O código não abriu como arquivo de informações do certificado. Pode ser uma pasta, um código incompleto, ou o arquivo ainda não chegou aos servidores: confira o código e confira de novo em 1 minuto.
        </Notice>
      )}
      {!equal && verification.json === 'ok' && verification.arte === 'falhou' && <Notice type="erro">A arte não abriu como imagem: confira o código da arte.</Notice>}
      {verification.liberaEmissao ? (
        <Notice type="ok">Tudo certo: JSON e arte abriram e batem.<p>{NOTICE_ERROR}</p></Notice>
      ) : (
        <Notice type="erro">
          <strong>Não deu para confirmar. A emissão fica travada.</strong>
          <p><strong>{NOTICE_ERROR}</strong></p>
          {verification.imageBate === false ? (
            // JSON de outra arte: abrir no celular não conserta; liberar emitiria o certificado com a arte errada para sempre
            <p><strong>O JSON aponta para outra arte: cole o par certo ou crie de novo.</strong></p>
          ) : canCheckbox && (
            <>
              <p>
                Código da arte: <code>{cidArtwork}</code> · código das informações: <code>{cidJson}</code>.{' '}
                <a className="cadeia-link" href={NETWORK.gatewaysIpfs[0] + cidArtwork} target="_blank" rel="noopener noreferrer">Abrir a arte</a>{' · '}
                <a className="cadeia-link" href={NETWORK.gatewaysIpfs[0] + cidJson} target="_blank" rel="noopener noreferrer">Abrir as informações</a>
              </p>
              <label>
                <input type="checkbox" checked={checkbox} onChange={(e) => setCheckbox(e.target.checked)} />{' '}
                Abri no celular: a arte aparece como imagem (não como lista de arquivos) e as informações do certificado mostram o título da equipe e image: ipfs://{cidArtwork}
              </label>
            </>
          )}
        </Notice>
      )}
    </div>
  );
}
