import type { Session } from '../../contracts/session';
import { abbreviate } from '../../metadata/format';
import { titleOfArtwork } from '../../session/titleOfArtwork';
import { MODULES } from './modules';

export type StepKey = keyof typeof MODULES;
export const STEPS = Object.keys(MODULES) as StepKey[];

const missing = (items: (string | false)[]) => items.filter((i): i is string => !!i);

// Estado de cada passo vem só da Sessao (nada de consulta à cadeia): rota, faltas (sem faltas = feito) e um detalhe opcional do "Pronto".
export function states(s: Session): Record<StepKey, { rota: string; falta: string[]; detalhe?: string }> {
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

// O passo da vez: o primeiro com pendência (ou o primeiro, se tudo está pronto).
export function nextStep(est: ReturnType<typeof states>): StepKey {
  return STEPS.find((k) => est[k].falta.length > 0) ?? STEPS[0];
}
