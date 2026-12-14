// Textos de cada módulo: usados no card do início e na moldura da página do módulo.
export const MODULES = {
  criar: { title: 'Criar o certificado', route: '/criar', does: 'Monta a arte e as informações do certificado.', needs: 'Nada: dá para começar já.' },
  publicar: { title: 'Publicar o contrato', route: '/publicar', does: 'Coloca o seu contrato de certificados na rede Sepolia.', needs: 'Carteira MetaMask conectada, com um pouco de SepoliaETH.' },
  emitir: { title: 'Entregar aos membros', route: '/emitir', does: 'Envia um certificado para a carteira de cada membro.', needs: 'Carteira conectada, contrato publicado e arte conferida.' },
  prova: { title: 'Prova e kit', route: '/prova', does: 'Mostra a prova da entrega e monta o kit para guardar.', needs: 'Contrato publicado e certificados emitidos.' },
  integracao: { title: 'Mostrar no seu site', route: '/integracao', does: 'Gera um texto pronto para uma IA ligar o certificado ao seu site.', needs: 'O endereço do contrato.' },
} as const;
