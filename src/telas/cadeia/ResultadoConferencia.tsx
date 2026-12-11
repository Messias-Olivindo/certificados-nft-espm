import { Aviso } from '../../ui/Aviso';
import type { ConferenciaCids } from '../../contracts/tipos';

export const AVISO_ERRO = 'Um certificado emitido com o código errado não pode ser corrigido: o contrato não troca o endereço nem apaga o certificado.';
const TXT = { ok: 'abriu', falhou: 'não abriu', bloqueado: 'sem resposta' } as const;

interface Props {
  conf: ConferenciaCids;
  caixa: boolean;
  setCaixa: (v: boolean) => void;
}

// Resultado da conferência no IPFS: o que abriu, o que não, e (se travou) a caixa "abri no celular" que libera.
export function ResultadoConferencia({ conf, caixa, setCaixa }: Props) {
  const bloqueado = conf.json === 'bloqueado' || conf.arte === 'bloqueado';
  const respondeuMasFalhou = !bloqueado && (conf.json === 'falhou' || conf.arte === 'falhou');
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
      {respondeuMasFalhou && (
        <Aviso tipo="erro">
          Os servidores responderam, mas não entregaram o arquivo. Eles podem estar ocupados: espere um minuto e confira de novo.
          Se continuar assim, confira se o código foi copiado inteiro.
        </Aviso>
      )}
      {conf.liberaEmissao ? (
        <Aviso tipo="ok">Tudo certo: JSON e arte abriram e batem.<p>{AVISO_ERRO}</p></Aviso>
      ) : (
        <Aviso tipo="erro">
          <strong>Não deu para confirmar. A emissão fica travada.</strong>
          <p><strong>{AVISO_ERRO}</strong></p>
          {conf.imageBate === false ? (
            // JSON de outra arte: abrir no celular não conserta; liberar emitiria o certificado com a arte errada para sempre
            <p><strong>O JSON aponta para outra arte: cole o par certo ou crie de novo.</strong></p>
          ) : (
            <label>
              <input type="checkbox" checked={caixa} onChange={(e) => setCaixa(e.target.checked)} />{' '}
              Abri o JSON e a arte no celular e funcionou
            </label>
          )}
        </Aviso>
      )}
    </div>
  );
}
