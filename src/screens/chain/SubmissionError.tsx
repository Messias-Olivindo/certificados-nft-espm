import { formatEther } from 'viem';
import { NETWORK } from '../../chain/network';
import { Notice } from '../../ui/Notice';
import { nextStep, type ScreenError } from './submission';
import './chain.css';

// Erro de publicar/emitir com o próximo passo: saldo = quanto falta + faucet; recusa = clicar de novo; rede = internet.
export function SubmissionError({ erro: error }: { erro: ScreenError }) {
  const { causa: cause, aoPublicar: onPublish, faltaWei: missingWei } = error;
  const next = cause === 'saldo'
    ? (
      <>
        {missingWei !== undefined && missingWei > 0n && <>faltam <strong>{formatEther(missingWei)} ETH</strong> na sua carteira. </>}
        Pegue SepoliaETH grátis no <a className="cadeia-link" href={NETWORK.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e clique de novo{onPublish ? ' em "Publicar meu contrato"' : ' em "Tentar de novo só os que falharam"'}.
      </>
    )
    : nextStep(cause, onPublish);
  return <Notice type="erro" nextStep={next}>{error.texto}</Notice>;
}
