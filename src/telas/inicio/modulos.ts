// Textos de cada módulo: usados no card do início e na moldura da página do módulo.
export const MODULOS = {
  criar: { titulo: 'Criar o certificado', rota: '/criar', faz: 'Monta a arte e as informações do certificado.', precisa: 'Nada: dá para começar já.' },
  publicar: { titulo: 'Publicar o contrato', rota: '/publicar', faz: 'Coloca o seu contrato de certificados na rede Sepolia.', precisa: 'Carteira MetaMask conectada, com um pouco de SepoliaETH.' },
  emitir: { titulo: 'Entregar aos membros', rota: '/emitir', faz: 'Envia um certificado para a carteira de cada membro.', precisa: 'Carteira conectada, contrato publicado e arte conferida.' },
  prova: { titulo: 'Prova e kit', rota: '/prova', faz: 'Mostra a prova da entrega e monta o kit para guardar.', precisa: 'Contrato publicado e certificados emitidos.' },
  integracao: { titulo: 'Mostrar no seu site', rota: '/integracao', faz: 'Gera um texto pronto para uma IA ligar o certificado ao seu site.', precisa: 'O endereço do contrato.' },
} as const;
