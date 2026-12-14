import { describe, expect, it } from 'vitest';
import { LIMITS, buildJson, findDataPersonal, labelBanned, labelReserved, validateRequest } from './index';
import { REASON_LABEL, normalizeForCheck } from './rules';
import { field, request, PNG_1X1 } from './fixtures';

describe('procurarDadoPessoal (item 3)', () => {
  const withValue = (value: string) => findDataPersonal([field({ id: 'x', rotulo: 'Equipe', valor: value })], 'Certificado', '');

  it.each([
    ['e-mail', 'fulano@espm.br'],
    ['CPF com máscara', '123.456.789-09'],
    ['CPF sem máscara', '12345678909'],
    ['RA (6+ dígitos isolados)', 'RA 123456'],
    ['7 dígitos', '1234567'],
  ])('barra %s no valor, com campoId e motivo em português', (_, value) => {
    const r = withValue(value);
    expect(r?.campoId).toBe('x');
    expect(r?.motivo).toMatch(/público/);
  });

  it('o motivo nunca repete o dado', () => expect(withValue('fulano@espm.br')?.motivo).not.toContain('fulano'));

  // T07-11 (CTO decidiu 20:36): 6+ dígitos isolados barram; os 5 controles passam.
  it.each(['12345', '2026-12-14', '14/12/2026', 'EQ-01', '1600x1131', 'Trilha de Cripto'])('"%s" passa', (v) => expect(withValue(v)).toBeNull());

  it.each(['14122026', 'ESPM-123456'])('"%s" barra como RA e o motivo ensina a escrever a data', (v) => {
    const reason = withValue(v)?.motivo;
    expect(reason).toContain('14/12/2026');
    expect(reason).toMatch(/RA/);
    expect(reason).toMatch(/público/);
  });

  // T07-14 (CTO decidiu 20:36): barra se QUALQUER palavra inteira do rótulo estiver na lista.
  it.each([
    'Nome', 'nome', 'NOME:', 'Nome da equipe', 'Nome do curso', 'Nome do aluno', 'Nome completo', 'Membros: 5', 'Membros: Ana, Bia',
    'RA', 'ra', 'RA do aluno', 'E-mail', 'e-mail', 'Email', 'EMAIL', 'e mail do contato', 'E-mail institucional', 'CPF', 'cpf',
    'Aluno', 'ALUNO', 'Alunos', 'Alunas', 'Aluna responsável', 'Matrícula', 'matricula', 'MATRÍCULAS', 'Participante',
    'Participantes', 'Membro', '  membro  ', 'Membros da equipe',
  ])('barra o rótulo "%s"', (label) => {
    expect(labelBanned(label)).toBe(true);
    expect(findDataPersonal([field({ id: 'r', rotulo: label, valor: 'Equipe 1' })], 'C', '')).toEqual({ campoId: 'r', motivo: REASON_LABEL });
  });

  it.each(['Nomeação', 'Equipe', 'Emissor', 'Data', 'Título', 'Turma', 'Identificador', 'Carga horária', 'Curso', 'Gmail', 'Rafael'])(
    'rótulo "%s" passa (palavra inteira, não pedaço)',
    (label) => {
      expect(labelBanned(label)).toBe(false);
      expect(findDataPersonal([field({ rotulo: label, valor: 'Finance ESPM' })], 'C', '')).toBeNull();
    },
  );

  it('o motivo do rótulo sugere a troca', () => expect(REASON_LABEL).toMatch(/use 'Equipe' ou 'Curso'/));

  it('olha o rótulo também pelo padrão de texto', () => {
    expect(findDataPersonal([field({ id: 'q', rotulo: 'fulano@espm.br', valor: 'x' })], 'C', '')?.campoId).toBe('q');
  });

  it('olha nome e descrição (sem campoId)', () => {
    expect(findDataPersonal([field()], 'Certificado de fulano@espm.br', '')).toEqual({ motivo: expect.stringMatching(/e-mail/) });
    expect(findDataPersonal([field()], 'Certificado', 'RA 1234567')).toEqual({ motivo: expect.any(String) });
  });

  it('pedido limpo passa', () => expect(findDataPersonal(request().campos, request().nome, request().descricao)).toBeNull());
});

// Volta 2 (revisões T-07 #3-#6): Unicode, rótulo com pontuação e CPF com espaço não driblam a regra.
describe('dado pessoal camuflado', () => {
  const ZW = '\u200B';
  const withValue = (value: string) => findDataPersonal([field({ id: 'x', rotulo: 'Equipe', valor: value })], 'Certificado', '');

  it('normalizarParaChecagem: NFKC + sem \\p{Cf}', () => {
    expect(normalizeForCheck(`１２３${ZW}４５６`)).toBe('123456');
    expect(normalizeForCheck('ana＠espm.br')).toBe('ana@espm.br');
    expect(normalizeForCheck('Trans\u00ADferível\u2060')).toBe('Transferível');
  });

  it.each([`123${ZW}456`, '１２３４５６', 'ana＠espm.br', `ana${ZW}@espm.br`, `123.456${ZW}.789-09`])('valor "%s" barra', (v) => {
    expect(withValue(v)?.campoId).toBe('x');
  });

  it.each([
    ['rótulo', [field({ id: 'x', rotulo: `RA${ZW} 123456`, valor: 'y' })], 'C', ''],
    ['nome', [field()], `Certificado １２３４５６`, ''],
    ['descrição', [field()], 'C', `contato ana＠espm.br`],
  ] as const)('o padrão vale também no %s', (_, fields, name, description) => {
    expect(findDataPersonal([...fields], name, description)).not.toBeNull();
  });

  it('o texto que vai ao SVG/JSON não muda (a normalização é só para checar)', () => {
    const p = request({ campos: [field({ rotulo: 'Ｅｑｕｉｐｅ', valor: `Trilha${ZW}１` })] });
    expect(validateRequest(p)).toEqual({ ok: true, pedido: p });
    expect(buildJson(p, 'bafy').attributes[0]).toEqual({ trait_type: 'Ｅｑｕｉｐｅ', value: `Trilha${ZW}１` });
  });

  it.each([`No${ZW}me`, 'Ｎｏｍｅ', 'R.A.', 'C.P.F.', 'E\u2011mail', 'E\u2013mail', 'E\u2212mail', 'e_mail', 'Nome-do-curso', 'r.a', `C${ZW}PF`])(
    'rótulo "%s" barra',
    (label) => {
      expect(labelBanned(label)).toBe(true);
      expect(findDataPersonal([field({ id: 'r', rotulo: label, valor: 'x' })], 'C', '')).toEqual({ campoId: 'r', motivo: REASON_LABEL });
    },
  );

  it.each(['Transferível\u200B', 'Trans\u00ADferível', 'Ｔｒａｎｓｆｅｒíｖｅｌ'])('"%s" é reservado → campos-invalidos', (label) => {
    expect(labelReserved(label)).toBe(true);
    expect(validateRequest(request({ campos: [field({ id: 't', rotulo: label })] }))).toMatchObject({ ok: false, erro: 'campos-invalidos', campoId: 't' });
  });

  // CPF: um padrão só, separadores '.', espaço ou '-' misturados.
  it.each(['123 456 789 09', '123.456.789 09', '123.456.789-09', '12345678909', '123-456-789-09', '123.456 789.09'])('CPF "%s" barra', (v) => {
    expect(withValue(v)?.motivo).toMatch(/CPF/);
  });
});

describe('rotuloReservado', () => {
  it('Transferível em qualquer caixa/acento', () => {
    for (const r of ['Transferível', 'transferivel', 'TRANSFERÍVEL', ' Transferivel: ']) expect(labelReserved(r)).toBe(true);
    expect(labelReserved('Transferência')).toBe(false);
  });
});

describe('montarJson (item 5)', () => {
  it('formato de gerarMetadado, todos os campos e Transferível: não por último', () => {
    expect(buildJson(request(), 'bafyarte')).toEqual({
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
  const refused = (body: unknown) => {
    const r = validateRequest(body);
    expect(r.ok).toBe(false);
    return r.ok ? undefined : r;
  };
  const withField = (extra: Record<string, unknown>) => ({ ...request(), campos: [{ ...field({ id: 'alvo' }), ...extra }] });

  it('pedido válido devolve um objeto novo só com os campos conhecidos', () => {
    const r = validateRequest({ ...request({ fundo: { tipo: 'arte', base64: PNG_1X1 } }), svg: '<svg/>', extra: 1 });
    expect(r).toEqual({ ok: true, pedido: request({ fundo: { tipo: 'arte', base64: PNG_1X1 } }) });
  });

  it.each([
    ['nulo', null], ['texto', 'oi'], ['lista', []],
    ['sem nome', { ...request(), nome: '' }],
    ['nome só espaço', { ...request(), nome: '   ' }],
    ['nome longo', { ...request(), nome: 'x'.repeat(LIMITS.nome + 1) }],
    ['descrição longa', { ...request(), descricao: 'x'.repeat(LIMITS.descricao + 1) }],
    ['descrição número', { ...request(), descricao: 3 }],
    ['código longo', { ...request(), codigoTurma: 'x'.repeat(LIMITS.codigoTurma + 1) }],
    ['fundo desconhecido', { ...request(), fundo: { tipo: 'svg' } }],
    ['arte sem base64', { ...request(), fundo: { tipo: 'arte' } }],
    ['0 campos', { ...request(), campos: [] }],
    ['11 campos', { ...request(), campos: Array.from({ length: 11 }, (_, i) => field({ id: `c${i}` })) }],
    ['campos não lista', { ...request(), campos: {} }],
  ])('recusa %s', (_, body) => expect(refused(body)?.erro).toBe('campos-invalidos'));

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
    const r = refused(withField(extra));
    expect(r).toMatchObject({ erro: 'campos-invalidos', campoId: 'alvo' });
    expect(r?.detalhe).toMatch(/[a-zà-ú]/);
  });

  it('limites aceitos: x/y 0 e 100, rótulo 40, valor 120, 10 campos, id de 32', () => {
    expect(validateRequest(withField({ x: 0, y: 100, rotulo: 'x'.repeat(40), valor: 'y'.repeat(120), id: 'a'.repeat(32) })).ok).toBe(true);
    expect(validateRequest({ ...request(), campos: Array.from({ length: 10 }, (_, i) => field({ id: `c${i}` })) }).ok).toBe(true);
  });

  it('id inválido (sem campoId: o id hostil não volta) e id repetido', () => {
    for (const id of ['A', 'a b', 'a"', 'x'.repeat(33), '', 7]) {
      const r = refused(withField({ id }));
      expect(r?.campoId).toBeUndefined();
    }
    expect(refused({ ...request(), campos: [field({ id: 'a' }), field({ id: 'a' })] })).toMatchObject({ campoId: 'a' });
  });
});
