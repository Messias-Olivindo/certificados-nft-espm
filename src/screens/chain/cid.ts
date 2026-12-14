// Validador de CID combinado entre as tarefas (cópia local: não importar de src/metadata/).
// CIDv0 = Qm + 44 base58; CIDv1 = baf + base32 minúsculo (aceita bafy… e bafkrei…).
export const CID_VALID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})$/;

// Tira espaços e o prefixo ipfs:// que o aluno costuma colar junto.
export const clearCid = (raw: string | undefined) => (raw ?? '').trim().replace(/^ipfs:\/\//i, '');
