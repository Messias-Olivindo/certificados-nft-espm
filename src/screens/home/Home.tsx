import type { KeyboardEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Session } from '../../contracts/session';
import { abbreviate } from '../../metadata/format';
import { Connect } from '../../session/Connect';
import { titleOfArtwork } from '../../session/titleOfArtwork';
import { useSession } from '../../session/useSession';
import { Card } from '../../ui/Card';
import { MODULES } from './modules';

const join = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);
const missing = (items: (string | false)[]) => items.filter((i): i is string => !!i);

// Estado de cada card vem só da Sessao (nada de consulta à cadeia): rota, faltas (sem faltas = feito) e um detalhe opcional do "Feito".
function states(s: Session): Record<keyof typeof MODULES, { rota: string; falta: string[]; detalhe?: string }> {
  const nIssued = s.resultados.filter((r) => r.status === 'emitido').length;
  const issued = nIssued > 0;
  const params = s.contrato ? new URLSearchParams({ contrato: s.contrato, ...(s.arte?.cidJson ? { cid: s.arte.cidJson } : {}) }) : null;
  return {
    criar: { rota: MODULES.criar.route, detalhe: s.arte && titleOfArtwork(s), falta: missing([!s.arte && 'criar a arte e as informações']) },
    publicar: { rota: MODULES.publicar.route, detalhe: s.contrato && `contrato ${abbreviate(s.contrato)}`, falta: missing([!s.contrato && !s.conexao && 'conectar a carteira', !s.contrato && 'publicar o contrato']) },
    emitir: {
      rota: MODULES.emitir.route,
      detalhe: `${nIssued} ${nIssued === 1 ? 'emitido' : 'emitidos'}`,
      falta: issued ? [] : missing([!s.conexao && 'conectar a carteira', !s.contrato && 'publicar o contrato', !s.arte?.conferida && 'conferir a arte']).concat(
        s.conexao && s.contrato && s.arte?.conferida ? ['emitir os certificados'] : [],
      ),
    },
    prova: { rota: MODULES.prova.route, falta: s.contrato && issued ? [] : missing([!s.contrato && 'publicar o contrato', !issued && 'emitir os certificados']) },
    integracao: { rota: params ? `${MODULES.integracao.route}?${params}` : MODULES.integracao.route, falta: missing([!s.contrato && 'o endereço do contrato']) },
  };
}

export function Home() {
  const [session] = useSession();
  const navigate = useNavigate();
  // Espaço não ativa <a>; Enter já ativa (não tratar: duplicaria a navegação).
  const onKeypress = (e: KeyboardEvent<HTMLAnchorElement>, route: string) => { if (e.key === ' ') { e.preventDefault(); navigate(route); } };
  const est = states(session);
  const keys = Object.keys(MODULES) as (keyof typeof MODULES)[];
  // 1 botão principal por tela: sem conexão é o Conectar; com conexão, o "Abrir" do primeiro card com "Falta" (ou do primeiro, se tudo feito).
  const principal = session.conexao ? keys.find((k) => est[k].falta.length > 0) ?? keys[0] : null;
  return (
    <main className="ui-pagina">
      <h1>Certificados ESPM</h1>
      <p className="ui-nunca" role="note">Este site <strong>nunca</strong> pede sua frase de recuperação.</p>
      {!session.conexao && <Connect />}
      <ul className="ui-grade">
        {keys.map((k) => {
          const { title, does, needs } = MODULES[k];
          const { rota: route, falta: f, detalhe: detail } = est[k];
          const state: ReactNode = f.length === 0
            ? <span className="ui-estado-feito">✓ Feito{detail && ` · ${detail}`}</span>
            : <span className="ui-estado-falta">Falta: {join(f)}</span>;
          return (
            <li key={k}>
              <Card titulo={title}>
                <p>{does}</p>
                <p><strong>Precisa:</strong> {needs}</p>
                <p>{state}</p>
                <p className="ui-acao"><Link className={k === principal ? 'botao botao-principal' : 'botao'} to={route}
                  onKeyDown={(e) => onKeypress(e, route)} aria-label={`Abrir: ${title}`}>Abrir</Link></p>
              </Card>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
