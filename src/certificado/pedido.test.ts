import { describe, expect, it } from 'vitest';
import { LIMITES, montarJson, procurarDadoPessoal, rotuloBarrado, rotuloReservado, validarPedido } from './index';
import { MOTIVO_ROTULO, normalizarParaChecagem } from './regras';
import { campo, pedido, PNG_1X1 } from './fixtures';

describe('procurarDadoPessoal (item 3)', () => {
  const comValor = (valor: string) => procurarDadoPessoal([campo({ id: 'x', rotulo: 'Equipe', valor })], 'Certificado', '');

  it.each([
    ['e-mail', 'fulano@espm.br'],
    ['CPF com máscara', '123.456.789-09'],
    ['CPF sem máscara', '12345678909'],
    ['RA (6+ dígitos isolados)', 'RA 123456'],
    ['7 dígitos', '1234567'],
  ])('barra %s no valor, com campoId e motivo em português', (_, valor) => {
    const r = comValor(valor);
    expect(r?.campoId).toBe('x');
    expect(r?.motivo).toMatch(/público/);
  });

  it('o motivo nunca repete o dado', () => expect(comValor('fulano@espm.br')?.motivo).not.toContain('fulano'));

  // T07-11 (CTO decidiu 20:36): 6+ dígitos isolados barram; os 5 controles passam.
  it.each(['12345', '2026-12-14', '14/12/2026', 'EQ-01', '1600x1131', 'Trilha de Cripto'])('"%s" passa', (v) => expect(comValor(v)).toBeNull());

  it.each(['14122026', 'ESPM-123456'])('"%s" barra como RA e o motivo ensina a escrever a data', (v) => {
    const motivo = comValor(v)?.motivo;
    expect(motivo).toContain('14/12/2026');
    expect(motivo).toMatch(/RA/);
    expect(motivo).toMatch(/público/);
  });

  // T07-14 (CTO decidiu 20:36): barra se QUALQUER palavra inteira do rótulo estiver na lista.
  it.each([
    'Nome', 'nome', 'NOME:', 'Nome da equipe', 'Nome do curso', 'Nome do aluno', 'Nome completo', 'Membros: 5', 'Membros: Ana, Bia',
    'RA', 'ra', 'RA do aluno', 'E-mail', 'e-mail', 'Email', 'EMAIL', 'e mail do contato', 'E-mail institucional', 'CPF', 'cpf',
    'Aluno', 'ALUNO', 'Alunos', 'Alunas', 'Aluna responsável', 'Matrícula', 'matricula', 'MATRÍCULAS', 'Participante',
    'Participantes', 'Membro', '  membro  ', 'Membros da equipe',
  ])('barra o rótulo "%s"', (rotulo) => {
    expect(rotuloBarrado(rotulo)).toBe(true);
    expect(procurarDadoPessoal([campo({ id: 'r', rotulo, valor: 'Equipe 1' })], 'C', '')).toEqual({ campoId: 'r', motivo: MOTIVO_ROTULO });
  });

  it.each(['Nomeação', 'Equipe', 'Emissor', 'Data', 'Título', 'Turma', 'Identificador', 'Carga horária', 'Curso', 'Gmail', 'Rafael'])(
    'rótulo "%s" passa (palavra inteira, não pedaço)',
    (rotulo) => {
      expect(rotuloBarrado(rotulo)).toBe(false);
      expect(procurarDadoPessoal([campo({ rotulo, valor: 'Finance ESPM' })], 'C', '')).toBeNull();
    },
  );

  it('o motivo do rótulo sugere a troca', () => expect(MOTIVO_ROTULO).toMatch(/use 'Equipe' ou 'Curso'/));

  it('olha o rótulo também pelo padrão de texto', () => {
    expect(procurarDadoPessoal([campo({ id: 'q', rotulo: 'fulano@espm.br', valor: 'x' })], 'C', '')?.campoId).toBe('q');
  });

  it('olha nome e descrição (sem campoId)', () => {
    expect(procurarDadoPessoal([campo()], 'Certificado de fulano@espm.br', '')).toEqual({ motivo: expect.stringMatching(/e-mail/) });
    expect(procurarDadoPessoal([campo()], 'Certificado', 'RA 1234567')).toEqual({ motivo: expect.any(String) });
  });

  it('pedido limpo passa', () => expect(procurarDadoPessoal(pedido().campos, pedido().nome, pedido().descricao)).toBeNull());
});

// Volta 2 (revisões T-07 #3-#6): Unicode, rótulo com pontuação e CPF com espaço não driblam a regra.
describe('dado pessoal camuflado', () => {
  const ZW = '\u200B';
  const comValor = (valor: string) => procurarDadoPessoal([campo({ id: 'x', rotulo: 'Equipe', valor })], 'Certificado', '');

  it('normalizarParaChecagem: NFKC + sem \\p{Cf}', () => {
    expect(normalizarParaChecagem(`１２３${ZW}４５６`)).toBe('123456');
    expect(normalizarParaChecagem('ana＠espm.br')).toBe('ana@espm.br');
    expect(normalizarParaChecagem('Trans\u00ADferível\u2060')).toBe('Transferível');
  });

  it.each([`123${ZW}456`, '１２３４５６', 'ana＠espm.br', `ana${ZW}@espm.br`, `123.456${ZW}.789-09`])('valor "%s" barra', (v) => {
    expect(comValor(v)?.campoId).toBe('x');
  });

  it.each([
    ['rótulo', [campo({ id: 'x', rotulo: `RA${ZW} 123456`, valor: 'y' })], 'C', ''],
    ['nome', [campo()], `Certificado １２３４５６`, ''],
    ['descrição', [campo()], 'C', `contato ana＠espm.br`],
  ] as const)('o padrão vale também no %s', (_, campos, nome, descricao) => {
    expect(procurarDadoPessoal([...campos], nome, descricao)).not.toBeNull();
  });

  it('o texto que vai ao SVG/JSON não muda (a normalização é só para checar)', () => {
    const p = pedido({ campos: [campo({ rotulo: 'Ｅｑｕｉｐｅ', valor: `Trilha${ZW}１` })] });
    expect(validarPedido(p)).toEqual({ ok: true, pedido: p });
    expect(montarJson(p, 'bafy').attributes[0]).toEqual({ trait_type: 'Ｅｑｕｉｐｅ', value: `Trilha${ZW}１` });
  });

  it.each([`No${ZW}me`, 'Ｎｏｍｅ', 'R.A.', 'C.P.F.', 'E\u2011mail', 'E\u2013mail', 'E\u2212mail', 'e_mail', 'Nome-do-curso', 'r.a', `C${ZW}PF`])(
    'rótulo "%s" barra',
    (rotulo) => {
      expect(rotuloBarrado(rotulo)).toBe(true);
      expect(procurarDadoPessoal([campo({ id: 'r', rotulo, valor: 'x' })], 'C', '')).toEqual({ campoId: 'r', motivo: MOTIVO_ROTULO });
    },
  );

  it.each(['Transferível\u200B', 'Trans\u00ADferível', 'Ｔｒａｎｓｆｅｒíｖｅｌ'])('"%s" é reservado → campos-invalidos', (rotulo) => {
    expect(rotuloReservado(rotulo)).toBe(true);
    expect(validarPedido(pedido({ campos: [campo({ id: 't', rotulo })] }))).toMatchObject({ ok: false, erro: 'campos-invalidos', campoId: 't' });
  });

  // CPF: um padrão só, separadores '.', espaço ou '-' misturados.
  it.each(['123 456 789 09', '123.456.789 09', '123.456.789-09', '12345678909', '123-456-789-09', '123.456 789.09'])('CPF "%s" barra', (v) => {
    expect(comValor(v)?.motivo).toMatch(/CPF/);
  });
});

describe('rotuloReservado', () => {
  it('Transferível em qualquer caixa/acento', () => {
    for (const r of ['Transferível', 'transferivel', 'TRANSFERÍVEL', ' Transferivel: ']) expect(rotuloReservado(r)).toBe(true);
    expect(rotuloReservado('Transferência')).toBe(false);
  });
});

describe('montarJson (item 5)', () => {
  it('formato de gerarMetadado, todos os campos e Transferível: não por último', () => {
    expect(montarJson(pedido(), 'bafyarte')).toEqual({
      name: 'Certificado Trilha de Cripto',
      description: 'Conclusão da trilha de cripto da Finance ESPM.',
      image: 'ipfs://bafyarte',
      attributes: [
        { trait_type: 'Título', value: 'Trilha de Cripto' },
        { trait_type: 'Emissor', value: 'Finance ESPM' },
        { trait_type: 'Data', value: '2026-12-14' }, // naImagem: false, vai mesmo assim
        { trait_type: 'Transferível', value: 'não' },
      ],
    });
  });
});

describe('validarPedido', () => {
  const recusado = (corpo: unknown) => {
    const r = validarPedido(corpo);
    expect(r.ok).toBe(false);
    return r.ok ? undefined : r;
  };
  const comCampo = (extra: Record<string, unknown>) => ({ ...pedido(), campos: [{ ...campo({ id: 'alvo' }), ...extra }] });

  it('pedido válido devolve um objeto novo só com os campos conhecidos', () => {
    const r = validarPedido({ ...pedido({ fundo: { tipo: 'arte', base64: PNG_1X1 } }), svg: '<svg/>', extra: 1 });
    expect(r).toEqual({ ok: true, pedido: pedido({ fundo: { tipo: 'arte', base64: PNG_1X1 } }) });
  });

  it.each([
    ['nulo', null], ['texto', 'oi'], ['lista', []],
    ['sem nome', { ...pedido(), nome: '' }],
    ['nome só espaço', { ...pedido(), nome: '   ' }],
    ['nome longo', { ...pedido(), nome: 'x'.repeat(LIMITES.nome + 1) }],
    ['descrição longa', { ...pedido(), descricao: 'x'.repeat(LIMITES.descricao + 1) }],
    ['descrição número', { ...pedido(), descricao: 3 }],
    ['código longo', { ...pedido(), codigoTurma: 'x'.repeat(LIMITES.codigoTurma + 1) }],
    ['fundo desconhecido', { ...pedido(), fundo: { tipo: 'svg' } }],
    ['arte sem base64', { ...pedido(), fundo: { tipo: 'arte' } }],
    ['0 campos', { ...pedido(), campos: [] }],
    ['11 campos', { ...pedido(), campos: Array.from({ length: 11 }, (_, i) => campo({ id: `c${i}` })) }],
    ['campos não lista', { ...pedido(), campos: {} }],
  ])('recusa %s', (_, corpo) => expect(recusado(corpo)?.erro).toBe('campos-invalidos'));

  it.each([
    ['x 1e400 (Infinity)', { x: Infinity }],
    ['x "50"', { x: '50' }],
    ['x null', { x: null }],
    ['x -1', { x: -1 }],
    ['y 101', { y: 101 }],
    ['x NaN', { x: NaN }],
    ['tamanho fora', { tamanho: 'G"><script>' }],
    ['cor fora', { cor: 'azul' }],
    ['naImagem texto', { naImagem: 'true' }],
    ['rótulo vazio', { rotulo: '  ' }],
    ['rótulo 41', { rotulo: 'x'.repeat(41) }],
    ['valor 121', { valor: 'x'.repeat(121) }],
    ['valor número', { valor: 5 }],
    ['rótulo Transferível', { rotulo: 'transferível' }],
  ])('recusa campo com %s, apontando o campoId', (_, extra) => {
    const r = recusado(comCampo(extra));
    expect(r).toMatchObject({ erro: 'campos-invalidos', campoId: 'alvo' });
    expect(r?.detalhe).toMatch(/[a-zà-ú]/);
  });

  it('limites aceitos: x/y 0 e 100, rótulo 40, valor 120, 10 campos, id de 32', () => {
    expect(validarPedido(comCampo({ x: 0, y: 100, rotulo: 'x'.repeat(40), valor: 'y'.repeat(120), id: 'a'.repeat(32) })).ok).toBe(true);
    expect(validarPedido({ ...pedido(), campos: Array.from({ length: 10 }, (_, i) => campo({ id: `c${i}` })) }).ok).toBe(true);
  });

  it('id inválido (sem campoId: o id hostil não volta) e id repetido', () => {
    for (const id of ['A', 'a b', 'a"', 'x'.repeat(33), '', 7]) {
      const r = recusado(comCampo({ id }));
      expect(r?.campoId).toBeUndefined();
    }
    expect(recusado({ ...pedido(), campos: [campo({ id: 'a' }), campo({ id: 'a' })] })).toMatchObject({ campoId: 'a' });
  });
});
