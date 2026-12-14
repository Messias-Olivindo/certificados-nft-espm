import { useId, useState } from 'react';
import { chain } from '../../chain';
import type { Address } from '../../contracts/types';
import { saveContract } from '../../session/storage';
import { useSession } from '../../session/useSession';
import { TermHelp } from '../../ui/TermHelp';
import { Notice } from '../../ui/Notice';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';

export function AlreadyHaveContract({ onContrato: onContract }: { onContrato?: (c: Address) => void }) {
  const [{ conexao: connection }] = useSession();
  const title = useId();
  const [end, setEnd] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [strange, setStrange] = useState<Address | null>(null); // serve, mas não é o de referência: pede confirmação
  const valid = /^0x[0-9a-fA-F]{40}$/.test(end.trim());

  function accept(c: Address) {
    saveContract(c);
    onContract?.(c);
  }

  async function check() {
    if (!connection) { setMsg('Conecte a carteira primeiro.'); return; }
    setMsg(null); setStrange(null); setBusy(true);
    try {
      const c = end.trim() as Address;
      const r = await chain.checarContrato(c);
      if (r.ok && !r.reconhecido) setStrange(c);
      else if (r.ok) accept(c);
      else setMsg(r.motivo ?? 'Este contrato não serve para emitir.');
    } catch {
      setMsg('Não consegui checar o contrato agora. Tente de novo.');
    } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby={title}>
      <h3 id={title}>Já tenho contrato</h3>
      <TermHelp termo="contrato" />
      <Field
        label="Endereço do contrato (começa com 0x)"
        value={end}
        onChange={(e) => { setEnd(e.target.value); setMsg(null); setStrange(null); }}
        help={!end.trim() ? 'Cole o endereço do contrato.' : undefined}
        error={end && !valid ? 'O endereço tem 42 caracteres e começa com 0x.' : undefined}
      />
      <Button onClick={check} disabled={!valid || busy}>{busy ? 'Checando…' : 'Checar contrato'}</Button>
      {msg && <Notice type="erro">{msg}</Notice>}
      {strange && (
        <Notice type="erro">
          Este contrato não é o de referência deste site (a página pública vai dizer "contrato não reconhecido"). Emitir nele mesmo assim?{' '}
          <Button onClick={() => accept(strange)}>Continuar mesmo assim</Button>
        </Notice>
      )}
    </section>
  );
}
