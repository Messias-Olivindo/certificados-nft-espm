import { useCallback, useId, useMemo, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { abbreviate } from '../metadata/format';
import { MODULES } from '../screens/home/modules';
import { STEPS, nextStep, states, type StepKey } from '../screens/home/states';
import { Connect } from '../session/Connect';
import { useSession } from '../session/useSession';
import { Button } from './Button';
import { SessionPanel } from './SessionPanel';
import { WalletPanelContext } from './walletPanel';

const SHORT: Record<StepKey, string> = { criar: 'Criar', publicar: 'Publicar', emitir: 'Entregar', prova: 'Prova', integracao: 'Site' };

// Casca de todas as rotas menos /c/*: topo com a carteira (painel), faixa da frase de recuperação, passos e a sessão no rodapé.
export function Shell() {
  const [session] = useSession();
  const { pathname } = useLocation();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const openPanel = useCallback(() => setOpen(true), []);
  const closePanel = useCallback(() => setOpen(false), []);
  const visible = open || held;
  const panel = useMemo(() => ({ open: visible, openPanel, closePanel, holdPanel: setHeld }), [visible, openPanel, closePanel]);

  const est = states(session);
  const route = pathname.toLowerCase().replace(/\/+$/, '') || '/'; // o Router não diferencia caixa nem a barra do fim
  const current = STEPS.find((k) => MODULES[k].route === route);
  const next = nextStep(est);
  const isDone = (k: StepKey) => est[k].falta.length === 0;
  const done = STEPS.filter(isDone).length;
  // Sem passo atual (Início): o passo da vez. N é o índice dele, não a contagem de prontos: "Integração" fica pronta só com o contrato,
  // então contar prontos mostraria "Passo 4 de 5 · Entregar aos membros" com a arte e o contrato prontos.
  const n = current ? STEPS.indexOf(current) + 1 : done === STEPS.length ? STEPS.length : STEPS.indexOf(next) + 1;
  const connection = session.conexao;

  return (
    <WalletPanelContext.Provider value={panel}>
      <div className="ui-casca">
        <header className="ui-topo">
          <Link to="/" className="ui-site">Certificados ESPM</Link>
          <Button className="ui-carteira" aria-expanded={visible} aria-controls={panelId} disabled={held}
            title={connection?.conta} onClick={visible ? closePanel : openPanel}>
            {connection ? abbreviate(connection.conta) : 'Conectar carteira'}
          </Button>
          <div id={panelId} className="ui-painel" hidden={!visible}><Connect /></div>
        </header>
        <p className="ui-nunca" role="note">Este site <strong>nunca</strong> pede sua frase de recuperação.</p>
        <nav className="ui-passos" aria-label="Passos">
          <ol>
            {STEPS.map((k, i) => (
              <li key={k} className={['ui-passo', isDone(k) && 'feito', k === next && !isDone(k) && 'proximo', k === current && 'atual'].filter(Boolean).join(' ')}>
                <Link to={est[k].rota} aria-current={k === current ? 'step' : undefined}>
                  <span className="ui-marca" aria-hidden="true">{isDone(k) ? '✓' : i + 1}</span>
                  <span className="ui-passo-nome">{SHORT[k]}</span>
                  {isDone(k) ? <span className="ui-oculto"> Pronto</span> : k === next && <span className="ui-oculto"> Próximo</span>}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <details
          key={pathname} // a lista fecha ao trocar de passo
          className="ui-passos-celular"
        >
          <summary>
            <span>Passo {n} de {STEPS.length} · {MODULES[STEPS[n - 1]].title}</span>
            <span className="ui-barra" aria-hidden="true"><span style={{ width: `${(done / STEPS.length) * 100}%` }} /></span>
          </summary>
          <ol>
            {STEPS.map((k, i) => (
              <li key={k}>
                <Link to={est[k].rota} className={'ui-passo-linha' + (k === current ? ' atual' : '')} aria-current={k === current ? 'step' : undefined}>
                  <span className="ui-marca" aria-hidden="true">{isDone(k) ? '✓' : i + 1}</span>
                  <strong>{MODULES[k].title}</strong>
                  {isDone(k) ? <span className="ui-pilula ui-pilula-pronto">✓ Pronto</span> : k === next && <span className="ui-pilula ui-pilula-proximo">▶ Próximo</span>}
                </Link>
              </li>
            ))}
          </ol>
        </details>
        <Outlet />
        <footer className="ui-rodape"><details><summary>Sua sessão</summary><SessionPanel /></details></footer>
      </div>
    </WalletPanelContext.Provider>
  );
}
