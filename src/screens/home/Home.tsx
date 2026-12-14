import { useId, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSession } from '../../session/useSession';
import { MODULES } from './modules';
import { STEPS, nextStep, states } from './states';

export function Home() {
  const [session] = useSession();
  const navigate = useNavigate();
  const nextId = useId();
  // Espaço não ativa <a>; Enter já ativa (não tratar: duplicaria a navegação).
  const onKeypress = (e: KeyboardEvent<HTMLAnchorElement>, route: string) => { if (e.key === ' ') { e.preventDefault(); navigate(route); } };
  const est = states(session);
  const next = nextStep(est);
  const started = !!session.arte || !!session.contrato || session.resultados.some((r) => r.status === 'emitido');
  return (
    <main className="ui-pagina">
      <h1>Certificados da sua equipe</h1>
      <section className="ui-proximo" aria-labelledby={nextId}>
        <h2 id={nextId}>Próximo passo</h2>
        <h3>{MODULES[next].title}</h3>
        <p>{MODULES[next].does}</p>
        {/* 1 botão principal por tela: este. Se o passo pede carteira e ela não está conectada, o bloqueio do próprio passo explica. */}
        <Link className="botao botao-principal" to={est[next].rota} onKeyDown={(e) => onKeypress(e, est[next].rota)}>{started ? 'Continuar' : 'Começar'}</Link>
      </section>
      <h2 className="ui-sub">Os 5 passos</h2>
      <ol className="ui-lista-passos">
        {STEPS.map((k, i) => {
          const { title, does } = MODULES[k];
          const { rota: route, falta: pending, detalhe: detail } = est[k];
          const done = pending.length === 0;
          return (
            <li key={k}>
              <span className="ui-marca" aria-hidden="true">{done ? '✓' : i + 1}</span>
              <div className="ui-passo-texto">
                <strong>{title}</strong>
                <span>{does}</span>
                {done && <span className="ui-estado-feito">✓ Pronto{detail && ` · ${detail}`}</span>}
              </div>
              <Link className="botao" to={route} onKeyDown={(e) => onKeypress(e, route)} aria-label={`Abrir: ${title}`}>Abrir</Link>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
