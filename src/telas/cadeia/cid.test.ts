import { expect, it } from 'vitest';
import { CID_VALIDO, limparCid } from './cid';

const v0 = 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG';
const v1 = 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi';
const raw = 'bafkreicvhjv5mipe2mk4uiq77tg5ykl7qevnj43ubonhtfj5jcseflxvsm';

it.each([v0, v1, raw])('aceita %s', (c) => expect(CID_VALIDO.test(c)).toBe(true));
it.each(['abc', '', 'bafyJSON', 'Qm' + '0'.repeat(44), v0.slice(0, -1), v1 + '!', v1.toUpperCase()])('recusa %j', (c) => expect(CID_VALIDO.test(c)).toBe(false));
it('limparCid tira espaço e ipfs://', () => expect(limparCid(`  ipfs://${v1} `)).toBe(v1));
