// Validador de CID combinado entre as tarefas (cópia local: não importar de src/metadado/).
// CIDv0 = Qm + 44 base58; CIDv1 = baf + base32 minúsculo (aceita bafy… e bafkrei…).
export const CID_VALIDO = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})$/;

// Tira espaços e o prefixo ipfs:// que o aluno costuma colar junto.
export const limparCid = (bruto: string | undefined) => (bruto ?? '').trim().replace(/^ipfs:\/\//i, '');
