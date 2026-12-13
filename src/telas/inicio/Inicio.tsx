import type { KeyboardEvent, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Sessao } from '../../contracts/sessao';
import { abreviar } from '../../metadado/formato';
import { Conectar } from '../../sessao/Conectar';
import { tituloDaArte } from '../../sessao/tituloDaArte';
import { usarSessao } from '../../sessao/usarSessao';
import { Card } from '../../ui/Card';
import { MODULOS } from './modulos';

const juntar = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`);
const falta = (itens: (string | false)[]) => itens.filter((i): i is string => !!i);

// Estado de cada card vem só da Sessao (nada de consulta à cadeia): rota, faltas (sem faltas = feito) e um detalhe opcional do "Feito".
function estados(s: Sessao): Record<keyof typeof MODULOS, { rota: string; falta: string[]; detalhe?: string }> {
  const nEmitidos = s.resultados.filter((r) => r.status === 'emitido').length;
  const emitido = nEmitidos > 0;
  const params = s.contrato ? new URLSearchParams({ contrato: s.contrato, ...(s.arte?.cidJson ? { cid: s.arte.cidJson } : {}) }) : null;
  return {
    criar: { rota: MODULOS.criar.rota, detalhe: s.arte && tituloDaArte(s), falta: falta([!s.arte && 'criar a arte e as informações']) },
    publicar: { rota: MODULOS.publicar.rota, detalhe: s.contrato && `contrato ${abreviar(s.contrato)}`, falta: falta([!s.contrato && !s.conexao && 'conectar a carteira', !s.contrato && 'publicar o contrato']) },
    emitir: {
      rota: MODULOS.emitir.rota,
      detalhe: `${nEmitidos} ${nEmitidos === 1 ? 'emitido' : 'emitidos'}`,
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
  const navegar = useNavigate();
  // Espaço não ativa <a>; Enter já ativa (não tratar: duplicaria a navegação).
  const aoTeclar = (e: KeyboardEvent<HTMLAnchorElement>, rota: string) => { if (e.key === ' ') { e.preventDefault(); navegar(rota); } };
  const est = estados(sessao);
  const chaves = Object.keys(MODULOS) as (keyof typeof MODULOS)[];
  // 1 botão principal por tela: sem conexão é o Conectar; com conexão, o "Abrir" do primeiro card com "Falta" (ou do primeiro, se tudo feito).
  const principal = sessao.conexao ? chaves.find((k) => est[k].falta.length > 0) ?? chaves[0] : null;
  return (
    <main className="ui-pagina">
      <h1>Certificados ESPM</h1>
      <p className="ui-nunca" role="note">Este site <strong>nunca</strong> pede sua frase de recuperação.</p>
      {!sessao.conexao && <Conectar />}
      <ul className="ui-grade">
        {chaves.map((k) => {
          const { titulo, faz, precisa } = MODULOS[k];
          const { rota, falta: f, detalhe } = est[k];
          const estado: ReactNode = f.length === 0
            ? <span className="ui-estado-feito">✓ Feito{detalhe && ` · ${detalhe}`}</span>
            : <span className="ui-estado-falta">Falta: {juntar(f)}</span>;
          return (
            <li key={k}>
              <Card titulo={titulo}>
                <p>{faz}</p>
                <p><strong>Precisa:</strong> {precisa}</p>
                <p>{estado}</p>
                <p className="ui-acao"><Link className={k === principal ? 'botao botao-principal' : 'botao'} to={rota}
                  onKeyDown={(e) => aoTeclar(e, rota)} aria-label={`Abrir: ${titulo}`}>Abrir</Link></p>
              </Card>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
