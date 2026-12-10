import { describe, expect, it } from 'vitest';
import { LIMITES, montarJson, procurarDadoPessoal, rotuloBarrado, rotuloReservado, validarPedido } from './index';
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

  it('5 dígitos, data com hífen e texto comum passam', () => {
    for (const v of ['12345', '2026-12-14', 'EQ-01', 'Trilha de Cripto']) expect(comValor(v)).toBeNull();
  });

  // Regra atual (CTO decide, regras.ts): 6+ dígitos seguidos barram mesmo quando são data ou código.
  it('regra atual: 14122026 e ESPM-123456 são barrados', () => {
    expect(comValor('14122026')).not.toBeNull();
    expect(comValor('ESPM-123456')).not.toBeNull();
  });

  it.each([
    'Nome', 'nome', 'NOME:', 'RA', 'ra', 'E-mail', 'e-mail', 'Email', 'EMAIL', 'CPF', 'cpf',
    'Aluno', 'ALUNO', 'Matrícula', 'matricula', 'MATRICULA', 'Participante', 'participante', 'Membro', '  membro  ',
  ])('barra o rótulo "%s"', (rotulo) => {
    expect(rotuloBarrado(rotulo)).toBe(true);
    expect(procurarDadoPessoal([campo({ id: 'r', rotulo, valor: 'Equipe 1' })], 'C', '')?.campoId).toBe('r');
  });

  // Regra atual (CTO decide, regras.ts): igualdade exata, então "Nome do curso" passa.
  it('regra atual: "Nome do curso", "Nome da equipe" e "Emissor" passam', () => {
    for (const rotulo of ['Nome do curso', 'Nome da equipe', 'Emissor', 'Identificador'])
      expect(procurarDadoPessoal([campo({ rotulo, valor: 'Finance ESPM' })], 'C', '')).toBeNull();
  });

  it('olha o rótulo também pelo padrão de texto', () => {
    expect(procurarDadoPessoal([campo({ id: 'q', rotulo: 'fulano@espm.br', valor: 'x' })], 'C', '')?.campoId).toBe('q');
  });

  it('olha nome e descrição (sem campoId)', () => {
    expect(procurarDadoPessoal([campo()], 'Certificado de fulano@espm.br', '')).toEqual({ motivo: expect.stringMatching(/e-mail/) });
    expect(procurarDadoPessoal([campo()], 'Certificado', 'RA 1234567')).toEqual({ motivo: expect.any(String) });
  });

  it('pedido limpo passa', () => expect(procurarDadoPessoal(pedido().campos, pedido().nome, pedido().descricao)).toBeNull());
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
