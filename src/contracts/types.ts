// Contratos do MVP certificados-nft-espm (CTO, 10/12). O DevOps copia esta pasta para src/contracts/ no T-00.
// Mudança aqui = mensagem "contrato · muda" no canal time, pelo CTO.
export type Address = `0x${string}`;
export type Hash = `0x${string}`;

// ---------- rede (única entrada de configuração; "pronto para mainnet" = trocar só isto) ----------
export interface Network {
  chainId: number;            // 11155111
  nome: string;               // "Sepolia"
  rpcs: string[];             // públicos, sem chave; fallback em ordem
  explorador: string;         // "https://sepolia.etherscan.io"
  gatewaysIpfs: string[];     // ex. "https://gateway.pinata.cloud/ipfs/"; ordem de tentativa
  faucet: string;             // faucet do Google, o mesmo da aula
}
// NETWORKS_ALLOWED (src/chain/network.ts) tem UMA entrada (Sepolia). Qualquer outro chainId = recusa.

// ---------- metadado (tela 2) ----------
export interface MetadataForm {
  nome: string;               // "Certificado Trilha de Cripto"
  descricao: string;
  emissor: string;            // sem valor padrão
  data: string;               // AAAA-MM-DD
  identificador: string;      // identificador da EQUIPE (ex. "EQ-01"), nunca de pessoa
}
// Formato igual a material/certificado.json; "Transferível" fixo em "não"; image = "ipfs://<cidArte>".
export interface Metadata {
  name: string; description: string; image: string;
  attributes: { trait_type: 'Emissor' | 'Data' | 'Identificador' | 'Transferível'; value: string }[];
}
export type GatewayState = 'ok' | 'falhou' | 'bloqueado';  // bloqueado = nenhum gateway respondeu, nem ao CID de controle (firewall); F7v1 H1
export interface CidsVerification {
  json: GatewayState;
  arte: GatewayState;
  imageBate: boolean | null;  // JSON.image === "ipfs://<cidArte>" (null se o JSON não abriu)
  nome: string | null;        // F7v1 P1: name do JSON lido nesta conferência (null se o JSON não abriu ou name não é texto)
  liberaEmissao: boolean;     // true só se json=ok, arte=ok, imageBate e cidArte≠cidJson; senão exige confirmacaoManual
}
// F7v1 H1: a confirmação manual (caixa "abri no celular") só existe com json='bloqueado' e cidArte≠cidJson. Com json/arte='falhou' a rede respondeu: trava sem caixa.

// ---------- cadeia (telas 1, 3, 4, 5, 6) ----------
export interface Connection { conta: Address; chainId: number; saldoWei: bigint }
export interface Cost { custoWei: bigint; faltaWei: bigint }  // faltaWei = 0 se o saldo cobre
export interface ContractCheck {
  ok: boolean;                // dono = conta, supportsInterface(0xb45a3c0e), safeMint simulável
  reconhecido: boolean;       // runtime sem o metadado CBOR final do solc (formato exato, criterios/T-02.md #4) = deployedBytecode sem CBOR; cobre cancun e osaka
  motivo?: string;            // texto para leigo quando ok=false
}
export interface AddressesValidation { validos: Address[]; erros: { linha: number; texto: string; motivo: string }[] }
export type IssuanceStatus = 'emitido' | 'pulado-ja-tem' | 'falhou' | 'pendente';
export interface IssuanceResult { membro: Address; status: IssuanceStatus; tokenId?: bigint; txHash?: Hash; erro?: string }
export interface TokenInfo {
  contrato: Address; id: bigint; dono: Address; tokenURI: string; locked: boolean;
  trava: { reverteu: boolean; erro?: string };   // simulação de transferFrom a partir do dono
}

export interface Chain {
  conectar(): Promise<Connection>;                                    // pede a MetaMask; troca/recusa rede ≠ Sepolia
  estimar(action: 'publicar' | { emitir: number }): Promise<Cost>;
  publicar(): Promise<{ contrato: Address; txHash: Hash }>;       // Certificado.sol de referência, initialOwner = conta
  checarContrato(contract: Address): Promise<ContractCheck>;
  validarEnderecos(text: string, contract?: Address): AddressesValidation; // checksum, sem repetido, ≠ zero, ≠ contrato
  emitir(contract: Address, members: Address[], uri: string,
         onProgress: (r: IssuanceResult) => void): Promise<IssuanceResult[]>; // uma tx por vez; balanceOf>0 pula
  lerToken(contract: Address, id: bigint): Promise<TokenInfo | null>;  // sem MetaMask (RPC público)
  listarTokens(contract: Address): Promise<TokenInfo[]>;               // ownerOf(0..) até reverter
  recuperarContratos(account: Address): Promise<Address[]>;             // CREATE dos nonces com bytecode reconhecido
  reconhecido(contract: Address): Promise<boolean>;
  verificarSourcify(contract: Address): Promise<'verificado' | 'ja-verificado' | 'falhou'>;
  linkRemix(contract: Address): string;                                // #code=...&version=...&evmVersion=cancun&optimize=false
  linkExplorador(target: Address | Hash, type: 'address' | 'tx' | 'token'): string;
}

// ---------- kit de entrega (tela 5) ----------
export interface Kit {
  equipe: string; contrato: Address; dono: Address; linkExplorador: string;
  cidArte: string; cidJson: string;
  tokens: { id: bigint; dono: Address; locked: boolean }[];
  trava: string;              // "recusado (<nome do erro>)" ou "NÃO recusou"
  paginasPublicas: string[];  // URLs /c/<contrato>/<id>
}
// formatarKit(kit): string em texto puro, blocos 1-4 como no desenho (bloco 4 = "Decisões: escrever à parte").

// ---------- integração (tela 7) ----------
export interface IntegrationData {
  contrato: Address; chainId: number; rpc: string; explorador: string;
  uriPadrao: string;          // "ipfs://<cidJson>"
  urlBase: string;            // "https://certificados-espm.vercel.app"
}
// gerarPrompt(dados, 'mostrar' | 'emitir'): string. Regras fixas no texto: só Sepolia; nunca frase-semente
// ou chave; nenhum nome/RA/e-mail no metadado; ABI mínima: safeMint(address,string), ownerOf, tokenURI, locked, owner.
