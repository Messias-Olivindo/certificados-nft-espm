import { useId, useState } from 'react';
import { cadeia } from '../../cadeia';
import type { Endereco } from '../../contracts/tipos';
import { gravarContrato } from '../../sessao/armazenamento';
import { usarSessao } from '../../sessao/usarSessao';
import { AjudaTermo } from '../../ui/AjudaTermo';
import { Aviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';

export function JaTenhoContrato({ onContrato }: { onContrato?: (c: Endereco) => void }) {
  const [{ conexao }] = usarSessao();
  const titulo = useId();
  const [end, setEnd] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [estranho, setEstranho] = useState<Endereco | null>(null); // serve, mas não é o de referência: pede confirmação
  const valido = /^0x[0-9a-fA-F]{40}$/.test(end.trim());

  function aceitar(c: Endereco) {
    gravarContrato(c);
    onContrato?.(c);
  }

  async function checar() {
    if (!conexao) { setMsg('Conecte a carteira primeiro.'); return; }
    setMsg(null); setEstranho(null); setOcupado(true);
    try {
      const c = end.trim() as Endereco;
      const r = await cadeia.checarContrato(c);
      if (r.ok && !r.reconhecido) setEstranho(c);
      else if (r.ok) aceitar(c);
      else setMsg(r.motivo ?? 'Este contrato não serve para emitir.');
    } catch {
      setMsg('Não consegui checar o contrato agora. Tente de novo.');
    } finally { setOcupado(false); }
  }

  return (
    <section aria-labelledby={titulo}>
      <h3 id={titulo}>Já tenho contrato</h3>
      <AjudaTermo termo="contrato" />
      <Campo
        rotulo="Endereço do contrato (começa com 0x)"
        value={end}
        onChange={(e) => { setEnd(e.target.value); setMsg(null); setEstranho(null); }}
        ajuda={!end.trim() ? 'Cole o endereço do contrato.' : undefined}
        erro={end && !valido ? 'O endereço tem 42 caracteres e começa com 0x.' : undefined}
      />
      <Botao onClick={checar} disabled={!valido || ocupado}>{ocupado ? 'Checando…' : 'Checar contrato'}</Botao>
      {msg && <Aviso tipo="erro">{msg}</Aviso>}
      {estranho && (
        <Aviso tipo="erro">
          Este contrato não é o de referência deste site (a página pública vai dizer "contrato não reconhecido"). Emitir nele mesmo assim?{' '}
          <Botao onClick={() => aceitar(estranho)}>Continuar mesmo assim</Botao>
        </Aviso>
      )}
    </section>
  );
}
