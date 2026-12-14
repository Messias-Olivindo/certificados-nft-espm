// M1 (10/12, msgs 59-89). Contrato da arte e do envio ao IPFS. Mudança aqui = "contrato · muda" pelo CTO.
// O DevOps/Backend copia para src/contracts/ no T-07.
import type { Address } from './types';

export type Size = 'P' | 'M' | 'G';
export type ColorText = 'clara' | 'escura';
export interface Field {
  id: string;                 // estável no navegador
  rotulo: string;             // ≤ 40 caracteres; padrão: Título, Emissor, Data, Equipe
  valor: string;              // ≤ 120 caracteres
  naImagem: boolean;          // 👁: desenhado na arte; sempre vai para o JSON
  x: number; y: number;       // CENTRO do texto, em % do certificado 1600×1131 (0-100, número finito); a arte COBRE a moldura (slice)
  tamanho: Size; cor: ColorText;
}
// "Transferível: não" NÃO é Campo: o servidor sempre acrescenta ao JSON (é o que o contrato garante).

export type Background =
  | { tipo: 'modelo' }                                      // modelo pronto do site (SVG nosso)
  | { tipo: 'arte'; base64: string };  // ≤ 1 MB decodificado; o navegador já redesenhou em canvas 1600×1131 JPEG (sem EXIF);
                                       // o servidor tira o mime da ASSINATURA dos bytes e RECONSTRÓI o href a partir dos bytes (M1b-1)

export interface IpfsRequest {
  codigoTurma: string;
  nome: string;               // name do JSON (≤ 80) = valor do campo Título na tela
  descricao: string;          // description do JSON (≤ 300), caixa própria na tela com texto padrão
  fundo: Background;
  campos: Field[];            // 1..10
}
export type IpfsError =
  | 'codigo-invalido' | 'envio-encerrado'                    // código errado / depois de 14/12/2026 23:59:59 -03:00 (ATE inclusive)
  | 'arte-invalida' | 'arte-grande'                          // bytes não são PNG/JPEG / > 1 MB
  | 'dado-pessoal'                                           // e-mail, CPF, RA (padrões) ou rótulo Nome/RA/E-mail/CPF/Aluno/Matrícula/Participante/Membro
  // rótulo 'Transferível' (sem acento/caixa) é reservado → 'campos-invalidos' (M1b-9)
  | 'campos-invalidos'                                       // limites de tamanho/quantidade/posição
  | 'pinata-falhou' | 'limite-atingido';                    // erro do Pinata / chave sem usos
export type IpfsResponse =
  | { ok: true; cidArte: string; cidJson: string }           // ambos públicos (gateway abre)
  | { ok: false; erro: IpfsError; detalhe: string; campoId?: string }; // detalhe em português simples

// POST /api/ipfs  body: PedidoIpfs (JSON)  →  RespostaIpfs (200 ok / 4xx erro do aluno / 502 Pinata)

// Funções PURAS em src/certificate/ (as mesmas no navegador, para a prévia, e na função, para o arquivo final):
export declare function escapeXml(text: string): string;
export declare function findDataPersonal(fields: Field[], name: string, description: string): { campoId?: string; motivo: string } | null;
export declare function buildSvg(background: Background, fields: Field[]): string;   // 1600×1131; fonte "system-ui, Arial, sans-serif"; só Campos com naImagem
export declare function buildJson(p: IpfsRequest, cidArtwork: string): {
  name: string; description: string; image: string;           // image = ipfs://<cidArte>
  attributes: { trait_type: string; value: string }[];        // campos + { Transferível: não }
};
export type { Address };
