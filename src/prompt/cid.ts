// Validador combinado: CIDv0 (Qm + 44 base58) ou CIDv1 (baf + base32 minúsculo).
const CID = '(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{50,})';
export const CID_VALIDO = new RegExp(`^${CID}$`);
export const URI_VALIDA = new RegExp(`^ipfs://${CID}$`);
