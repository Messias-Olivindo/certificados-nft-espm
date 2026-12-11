import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Sessao } from '../../contracts/sessao';
import { usarSessao } from '../../sessao/usarSessao';
import { Card } from '../../ui/Card';
import { MODULOS } from './modulos';

const juntar = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);
const falta = (itens: (string | false)[]) => itens.filter((i): i is string => !!i);

// Estado de cada card vem só da Sessao: [rota, faltas]; sem faltas = feito.
function estados(s: Sessao) {
  const emitido = s.resultados.some((r) => r.status === 'emitido');
  const params = s.contrato ? new URLSearchParams({ contrato: s.contrato, ...(s.arte?.cidJson ? { cid: s.arte.cidJson } : {}) }) : null;
  return {
    criar: { rota: MODULOS.criar.rota, falta: falta([!s.arte && 'criar a arte e as informações']) },
    publicar: { rota: MODULOS.publicar.rota, falta: falta([!s.contrato && !s.conexao && 'conectar a carteira', !s.contrato && 'publicar o contrato']) },
    emitir: {
      rota: MODULOS.emitir.rota,
      falta: emitido ? [] : falta([!s.conexao && 'conectar a carteira', !s.contrato && 'publicar o contrato', !s.arte?.conferida && 'conferir a arte']).concat(
        s.conexao && s.contrato && s.arte?.conferida ? ['emitir os certificados'] : [],
      ),
    },
    prova: { rota: MODULOS.prova.rota, falta: s.contrato && emitido ? [] : falta([!s.contrato && 'publicar o contrato', !emitido && 'emitir os certificados']) },
    integracao: { rota: params ? `${MODULOS.integracao.rota}?${params}` : MODULOS.integracao.rota, falta: falta([!s.contrato && 'o endereço do contrato']) },
  };
}

export function Inicio() {
  const [sessao] = usarSessao();
  const est = estados(sessao);
  return (
    <main className="ui-pagina">
      <h1>Certificados ESPM</h1>
      <p className="ui-nunca" role="note">Este site <strong>nunca</strong> pede sua frase de recuperação.</p>
      <ul className="ui-grade">
        {(Object.keys(MODULOS) as (keyof typeof MODULOS)[]).map((k) => {
          const { titulo, faz, precisa } = MODULOS[k];
          const { rota, falta: f } = est[k];
          const estado: ReactNode = f.length === 0
            ? <span className="ui-estado-feito">✓ Feito</span>
            : <span className="ui-estado-falta">Falta: {juntar(f)}</span>;
          return (
            <li key={k}>
              <Card titulo={titulo}>
                <p>{faz}</p>
                <p><strong>Precisa:</strong> {precisa}</p>
                <p>{estado}</p>
                <p className="ui-acao"><Link className="botao" to={rota} aria-label={`Abrir: ${titulo}`}>Abrir</Link></p>
              </Card>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
