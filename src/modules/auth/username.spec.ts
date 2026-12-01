import {
  normalizeUsername,
  slugifyUsername,
  usernameCandidates,
  usernameProblem,
  withNumber,
} from './username';

describe('username rules', () => {
  it.each(['joao', 'joao.macamo', 'joao_m', 'j0a0', 'abc', 'a'.repeat(20)])(
    'aceita %p',
    (username) => expect(usernameProblem(username)).toBeNull(),
  );

  it.each([
    ['jo', 'curto de mais'],
    ['a'.repeat(21), 'comprido de mais'],
    ['1joao', 'começa por um número'],
    ['.joao', 'começa por um ponto'],
    ['joao.', 'acaba num ponto'],
    ['joao_', 'acaba num sublinhado'],
    ['joao..m', 'dois pontos seguidos'],
    ['joao._m', 'dois sinais seguidos'],
    ['João', 'tem acento'],
    ['joao macamo', 'tem um espaço'],
    ['JOAO', 'tem maiúsculas (normaliza-se antes)'],
  ])('recusa %p (%s)', (username) => {
    expect(usernameProblem(username)).toBe('INVALID');
  });

  it('recusa os nomes reservados', () => {
    expect(usernameProblem('admin')).toBe('RESERVED');
    expect(usernameProblem('zuno')).toBe('RESERVED');
  });

  it.each([
    'admin.mz',
    'administrador',
    'suporte_zuno',
    'support1',
    'moderador.mz',
    'equipa.zuno',
    'zunomz',
  ])('recusa %p, que se faz passar pela equipa', (username) =>
    expect(usernameProblem(username)).toBe('RESERVED'),
  );

  it('não sugere variantes de um nome reservado', () => {
    const candidates = usernameCandidates('admin', 'Ana Mondlane');
    expect(candidates.some((c) => c.startsWith('admin'))).toBe(false);
    expect(candidates[0]).toBe('ana.mondlane');
  });

  it('normaliza: tira espaços, o "@" e passa a minúsculas', () => {
    expect(normalizeUsername('  @Joao.Macamo ')).toBe('joao.macamo');
  });

  it('leva qualquer texto à forma de um nome de utilizador', () => {
    expect(slugifyUsername('João  da Silva!')).toBe('joao.da.silva');
    expect(slugifyUsername('2Pac')).toBe('pac');
    expect(slugifyUsername('Maria__Tembe..')).toBe('maria_tembe');
  });

  it('sugere a partir do nome e do que se escreveu, todos válidos e sem repetidos', () => {
    const candidates = usernameCandidates('joao', 'João Macamo');

    expect(candidates.slice(0, 5)).toEqual([
      'joao',
      'joao.macamo',
      'joaomacamo',
      'joao_macamo',
      'macamo.joao',
    ]);
    expect(new Set(candidates).size).toBe(candidates.length);
    candidates.forEach((c) => expect(usernameProblem(c)).toBeNull());
  });

  it('sugere a partir do nome mesmo quando o que se escreveu não serve', () => {
    const candidates = usernameCandidates('!!', 'Ana Mondlane');
    expect(candidates[0]).toBe('ana.mondlane');
  });

  it('põe um número no fim sem passar dos 20 caracteres', () => {
    expect(withNumber('joao.macamo', 7)).toBe('joao.macamo7');
    expect(withNumber('administrador.zuno.x', 258)).toBe(
      'administrador.zun258',
    );
    expect(withNumber('administrador.zuno.x', 258).length).toBeLessThanOrEqual(
      20,
    );
  });
});
