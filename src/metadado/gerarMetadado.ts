import type { FormMetadado, Metadado } from '../contracts/tipos';

// Formato idêntico a material/certificado.json da aula. Sem dado de pessoa.
export function gerarMetadado(form: FormMetadado, cidArte: string): Metadado {
  return {
    name: form.nome.trim(),
    description: form.descricao.trim(),
    image: `ipfs://${cidArte.trim()}`,
    attributes: [
      { trait_type: 'Emissor', value: form.emissor.trim() },
      { trait_type: 'Data', value: form.data.trim() },
      { trait_type: 'Identificador', value: form.identificador.trim() },
      { trait_type: 'Transferível', value: 'não' },
    ],
  };
}
