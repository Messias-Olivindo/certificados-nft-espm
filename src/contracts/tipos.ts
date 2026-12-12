// Contratos do MVP certificados-nft-espm (CTO, 10/12). O DevOps copia esta pasta para src/contracts/ no T-00.
// Mudança aqui = mensagem "contrato · muda" no canal time, pelo CTO.
export type Endereco = `0x${string}`;
export type Hash = `0x${string}`;

// ---------- rede (única entrada de configuração; "pronto para mainnet" = trocar só isto) ----------
export interface Rede {
  chainId: number;            // 11155111
  nome: string;               // "Sepolia"
  rpcs: string[];             // públicos, sem chave; fallback em ordem
  explorador: string;         // "https://sepolia.etherscan.io"
  gatewaysIpfs: string[];     // ex. "https://gateway.pinata.cloud/ipfs/"; ordem de tentativa
  faucet: string;             // faucet do Google, o mesmo da aula
}
// REDES_PERMITIDAS tem UMA entrada (Sepolia). Qualquer outro chainId = recusa.

// ---------- metadado (tela 2) ----------
export interface FormMetadado {
  nome: string;               // "Certificado Trilha de Cripto"
  descricao: string;
  emissor: string;            // sem valor padrão
  data: string;               // AAAA-MM-DD
  identificador: string;      // identificador da EQUIPE (ex. "EQ-01"), nunca de pessoa
}
// Formato igual a material/certificado.json; "Transferível" fixo em "não"; image = "ipfs://<cidArte>".
export interface Metadado {
  name: string; description: string; image: string;
  attributes: { trait_type: 'Emissor' | 'Data' | 'Identificador' | 'Transferível'; value: string }[];
}
export type EstadoGateway = 'ok' | 'falhou' | 'bloqueado';  // bloqueado = nenhum gateway respondeu, nem ao CID de controle (firewall); F7v1 H1
export interface ConferenciaCids {
  json: EstadoGateway;
  arte: EstadoGateway;
  imageBate: boolean | null;  // JSON.image === "ipfs://<cidArte>" (null se o JSON não abriu)
  nome: string | null;        // F7v1 P1: name do JSON lido nesta conferência (null se o JSON não abriu ou name não é texto)
  liberaEmissao: boolean;     // true só se json=ok, arte=ok, imageBate e cidArte≠cidJson; senão exige confirmacaoManual
}
// F7v1 H1: a confirmação manual (caixa "abri no celular") só existe com json='bloqueado' e cidArte≠cidJson. Com json/arte='falhou' a rede respondeu: trava sem caixa.

// ---------- cadeia (telas 1, 3, 4, 5, 6) ----------
export interface Conexao { conta: Endereco; chainId: number; saldoWei: bigint }
export interface Custo { custoWei: bigint; faltaWei: bigint }  // faltaWei = 0 se o saldo cobre
export interface ChecagemContrato {
  ok: boolean;                // dono = conta, supportsInterface(0xb45a3c0e), safeMint simulável
  reconhecido: boolean;       // runtime sem o metadado CBOR final do solc (formato exato, criterios/T-02.md #4) = deployedBytecode sem CBOR; cobre cancun e osaka
  motivo?: string;            // texto para leigo quando ok=false
}
export interface ValidacaoEnderecos { validos: Endereco[]; erros: { linha: number; texto: string; motivo: string }[] }
export type StatusEmissao = 'emitido' | 'pulado-ja-tem' | 'falhou' | 'pendente';
export interface ResultadoEmissao { membro: Endereco; status: StatusEmissao; tokenId?: bigint; txHash?: Hash; erro?: string }
export interface TokenInfo {
  contrato: Endereco; id: bigint; dono: Endereco; tokenURI: string; locked: boolean;
  trava: { reverteu: boolean; erro?: string };   // simulação de transferFrom a partir do dono
}

export interface Cadeia {
  conectar(): Promise<Conexao>;                                    // pede a MetaMask; troca/recusa rede ≠ Sepolia
  estimar(acao: 'publicar' | { emitir: number }): Promise<Custo>;
  publicar(): Promise<{ contrato: Endereco; txHash: Hash }>;       // Certificado.sol de referência, initialOwner = conta
  checarContrato(contrato: Endereco): Promise<ChecagemContrato>;
  validarEnderecos(texto: string, contrato?: Endereco): ValidacaoEnderecos; // checksum, sem repetido, ≠ zero, ≠ contrato
  emitir(contrato: Endereco, membros: Endereco[], uri: string,
         aoProgredir: (r: ResultadoEmissao) => void): Promise<ResultadoEmissao[]>; // uma tx por vez; balanceOf>0 pula
  lerToken(contrato: Endereco, id: bigint): Promise<TokenInfo | null>;  // sem MetaMask (RPC público)
  listarTokens(contrato: Endereco): Promise<TokenInfo[]>;               // ownerOf(0..) até reverter
  recuperarContratos(conta: Endereco): Promise<Endereco[]>;             // CREATE dos nonces com bytecode reconhecido
  reconhecido(contrato: Endereco): Promise<boolean>;
  verificarSourcify(contrato: Endereco): Promise<'verificado' | 'ja-verificado' | 'falhou'>;
  linkRemix(contrato: Endereco): string;                                // #code=...&version=...&evmVersion=cancun&optimize=false
  linkExplorador(alvo: Endereco | Hash, tipo: 'address' | 'tx' | 'token'): string;
}

// ---------- kit de entrega (tela 5) ----------
export interface Kit {
  equipe: string; contrato: Endereco; dono: Endereco; linkExplorador: string;
  cidArte: string; cidJson: string;
  tokens: { id: bigint; dono: Endereco; locked: boolean }[];
  trava: string;              // "recusado (<nome do erro>)" ou "NÃO recusou"
  paginasPublicas: string[];  // URLs /c/<contrato>/<id>
}
// formatarKit(kit): string em texto puro, blocos 1-4 como no desenho (bloco 4 = "Decisões: escrever à parte").

// ---------- integração (tela 7) ----------
export interface DadosIntegracao {
  contrato: Endereco; chainId: number; rpc: string; explorador: string;
  uriPadrao: string;          // "ipfs://<cidJson>"
  urlBase: string;            // "https://certificados-espm.vercel.app"
}
// gerarPrompt(dados, 'mostrar' | 'emitir'): string. Regras fixas no texto: só Sepolia; nunca frase-semente
// ou chave; nenhum nome/RA/e-mail no metadado; ABI mínima: safeMint(address,string), ownerOf, tokenURI, locked, owner.
