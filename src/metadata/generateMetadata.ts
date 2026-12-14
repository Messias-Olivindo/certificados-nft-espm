import type { MetadataForm, Metadata } from '../contracts/types';

// Formato idêntico a material/certificado.json da aula. Sem dado de pessoa.
export function generateMetadata(form: MetadataForm, cidArtwork: string): Metadata {
  return {
    name: form.nome.trim(),
    description: form.descricao.trim(),
    image: `ipfs://${cidArtwork.trim()}`,
    attributes: [
      { trait_type: 'Emissor', value: form.emissor.trim() },
      { trait_type: 'Data', value: form.data.trim() },
      { trait_type: 'Identificador', value: form.identificador.trim() },
      { trait_type: 'Transferível', value: 'não' },
    ],
  };
}
