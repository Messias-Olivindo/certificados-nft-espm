import { formatEther } from 'viem';
import { REDE } from '../../cadeia/rede';
import { Aviso } from '../../ui/Aviso';
import { passoSeguinte, type ErroTela } from './envio';
import './cadeia.css';

// Erro de publicar/emitir com o próximo passo: saldo = quanto falta + faucet; recusa = clicar de novo; rede = internet.
export function ErroEnvio({ erro }: { erro: ErroTela }) {
  const { causa, aoPublicar, faltaWei } = erro;
  const proximo = causa === 'saldo'
    ? (
      <>
        {faltaWei !== undefined && faltaWei > 0n && <>faltam <strong>{formatEther(faltaWei)} ETH</strong> na sua carteira. </>}
        Pegue SepoliaETH grátis no <a className="cadeia-link" href={REDE.faucet} target="_blank" rel="noopener noreferrer">faucet</a> e clique de novo{aoPublicar ? ' em "Publicar meu contrato"' : ' em "Tentar de novo só os que falharam"'}.
      </>
    )
    : passoSeguinte(causa, aoPublicar);
  return <Aviso tipo="erro" proximoPasso={proximo}>{erro.texto}</Aviso>;
}
