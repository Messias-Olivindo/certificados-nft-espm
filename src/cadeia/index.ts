import { cadeiaMock } from '../contracts/mock';
import type { Cadeia } from '../contracts/tipos';

// T-00 = mock; o T-02 troca pela implementação real (viem).
export const cadeia: Cadeia = cadeiaMock;
