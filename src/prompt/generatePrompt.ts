import type { IntegrationData } from '../contracts/types';
import { URI_VALID } from './cid';

export type PromptVersion = 'mostrar' | 'emitir';

const ABI = `safeMint(address,string)   // só o dono chama
ownerOf(uint256)   // retorna o dono do certificado
tokenURI(uint256)  // retorna o endereço IPFS do JSON
locked(uint256)    // retorna true se o certificado é intransferível
owner()            // retorna o dono do contrato`;

export const PHRASE_WITHOUT_SAFEMINT = 'Nesta versão NÃO chame safeMint nem emita certificados: use só as funções de leitura.';

export function generatePrompt(d: IntegrationData, version: PromptVersion): string {
  const issue = version === 'emitir';
  // defesa em profundidade: URI fora do formato (ex.: com quebra de linha) = "não informado"
  const uriDefault = URI_VALID.test(d.uriPadrao) ? d.uriPadrao : '';
  const uri = uriDefault
    ? uriDefault
    : '(ainda não informado: a equipe deve informar o CID do JSON do certificado antes de começar)';
  const build = issue
    ? `A página de verificação: a pessoa digita o número do certificado; a página lê ownerOf, tokenURI e locked, busca o JSON num gateway IPFS e mostra a imagem e os dados. Só leitura, sem carteira.
MAIS uma tela de emissão só para o dono do contrato: ela só libera os botões se owner() for igual à conta da MetaMask. O dono cola endereços e chama safeMint(endereço, "${uriDefault || '<endereço IPFS do JSON, que a equipe informa>'}") um por vez, confirmando cada um na MetaMask.`
    : `Uma página de verificação: a pessoa digita o número do certificado; a página lê ownerOf, tokenURI e locked, busca o JSON num gateway IPFS e mostra a imagem e os dados. Só leitura, sem carteira.
${PHRASE_WITHOUT_SAFEMINT}`;

  return `Você é um ajudante de uma equipe de estudantes de administração e marketing que nunca programou. Nosso projeto: um certificado digital intransferível (NFT ERC-721 travado pela EIP-5192) já publicado na rede de teste Sepolia. Queremos ligar esse certificado ao sistema que a equipe está montando.

Os dados:
- Endereço do contrato: ${d.contrato}
- Rede: Sepolia (chainId ${d.chainId})
- RPC público: ${d.rpc}
- Explorador: ${d.explorador} (contrato: ${d.explorador}/address/${d.contrato})
- JSON do certificado: ${uri}
- Site do projeto: ${d.urlBase}

Funções do contrato (ABI mínima):
${ABI}

O que construir:
${build}

Guie a gente uma etapa por vez. Em cada etapa, diga o que clicar, o que deve aparecer na tela e o erro mais comum. Espere a gente responder "feito" antes de passar para a próxima.

Regras:
1. Só a rede de teste Sepolia (chainId ${d.chainId}); nunca dinheiro real, nunca mainnet.
2. Nunca peça nem aceite frase-semente nem chave privada.
3. Nenhum nome, RA ou e-mail no metadado do certificado.
4. Português simples.
5. Guie uma etapa por vez.
`;
}
