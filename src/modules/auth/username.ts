/**
 * Regras do nome de utilizador, sem base de dados.
 *
 * 3 a 20 caracteres: letras a–z, dígitos, "." e "_". Começa por uma letra,
 * não acaba em "." nem "_", e não tem dois sinais seguidos. Guarda-se em
 * minúsculas, sem "@" à frente. A app tem uma cópia destas regras
 * (zuno-frontEnd/lib/username.ts) para avisar enquanto se escreve; a última
 * palavra é sempre a daqui.
 */

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

export const USERNAME_PATTERN = /^[a-z](?:[a-z0-9]|[._](?=[a-z0-9]))*$/;

/** Nomes que ninguém pode ter: confundem-se com a equipa ou com a própria app. */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  'admin',
  'administrador',
  'zuno',
  'suporte',
  'support',
  'ajuda',
  'help',
  'root',
  'sistema',
  'system',
  'api',
  'me',
  'null',
  'undefined',
  'moderador',
  'mpesa',
]);

export type UsernameProblem = 'INVALID' | 'RESERVED';

/** Tira espaços nas pontas e o "@" do início, e passa a minúsculas. */
export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

/** O que impede este nome (já normalizado) de ser usado, ou null se puder. */
export function usernameProblem(username: string): UsernameProblem | null {
  if (
    username.length < USERNAME_MIN_LENGTH ||
    username.length > USERNAME_MAX_LENGTH ||
    !USERNAME_PATTERN.test(username)
  ) {
    return 'INVALID';
  }
  return isReservedUsername(username) ? 'RESERVED' : null;
}

/** Começos que fariam passar uma conta qualquer pela equipa (admin.mz, suporte_zuno…). */
const RESERVED_PREFIXES = ['admin', 'suporte', 'support', 'moderador'];

/**
 * Reservado: um dos nomes da lista, um que comece como a equipa, ou um que
 * tenha "zuno". Assim ninguém se faz passar pela Zuno.
 */
export function isReservedUsername(username: string): boolean {
  return (
    RESERVED_USERNAMES.has(username) ||
    username.includes('zuno') ||
    RESERVED_PREFIXES.some((prefix) => username.startsWith(prefix))
  );
}

export function isValidUsername(username: string): boolean {
  return usernameProblem(username) === null;
}

/** O texto a mostrar para cada problema. */
export function usernameProblemMessage(
  problem: UsernameProblem | 'TAKEN',
): string {
  switch (problem) {
    case 'TAKEN':
      return 'Este nome de utilizador já existe.';
    case 'RESERVED':
      return 'Este nome está reservado.';
    default:
      return `Usa ${USERNAME_MIN_LENGTH} a ${USERNAME_MAX_LENGTH} caracteres: letras, números, ponto e sublinhado, a começar por uma letra.`;
  }
}

const stripAccents = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Leva qualquer texto à forma de um nome de utilizador: sem acentos, em
 * minúsculas, com espaços e outros sinais a virar ".", sem sinais repetidos
 * nem nas pontas, a começar por uma letra e dentro do tamanho máximo.
 * Pode devolver menos de 3 caracteres; quem chama decide o que fazer.
 */
export function slugifyUsername(
  value: string,
  maxLength = USERNAME_MAX_LENGTH,
): string {
  return stripAccents(value)
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '.')
    .replace(/[._]{2,}/g, (run) => run[0])
    .replace(/^[^a-z]+/, '')
    .slice(0, maxLength)
    .replace(/[._]+$/, '');
}

/** As palavras de um nome, já sem acentos: "João da Silva" → ["joao", "da", "silva"]. */
function nameWords(name: string): string[] {
  return stripAccents(name)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

const fits = (candidate: string) => isValidUsername(candidate);

/**
 * Nomes de utilizador possíveis, do mais natural para o menos, a partir do
 * que a pessoa escreveu e do nome dela. Todos com formato válido e sem
 * repetidos; quem chama tira os que já existem.
 *
 *   typed "joao", name "João Macamo" →
 *   joao.macamo, joaomacamo, joao_macamo, macamo.joao, joao.m, …
 */
export function usernameCandidates(typed: string, name = ''): string[] {
  // De um nome reservado não se tiram sugestões: "admin" não deve dar "admin.mz".
  const typedSlug = slugifyUsername(normalizeUsername(typed));
  const base = isReservedUsername(typedSlug) ? '' : typedSlug;
  const words = nameWords(name);
  const first = words[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1] : '';

  const out: string[] = [];
  const add = (value: string) => {
    const candidate = slugifyUsername(value);
    if (fits(candidate) && !out.includes(candidate)) out.push(candidate);
  };

  add(base);

  if (first && last) {
    add(`${first}.${last}`);
    add(`${first}${last}`);
    add(`${first}_${last}`);
    add(`${last}.${first}`);
    add(`${first}.${last[0]}`);
    add(`${first[0]}.${last}`);
  }

  // O que a pessoa escreveu, combinado com o nome dela.
  if (base) {
    const baseRoot = base.split(/[._]/)[0];
    if (last && baseRoot !== last) {
      add(`${base}.${last}`);
      add(`${base}_${last}`);
    }
    if (first && baseRoot !== first) add(`${base}.${first}`);
    add(`${base}.mz`);
    add(`${base}_mz`);
    add(`${base}.maputo`);
  } else if (first) {
    add(first);
  }

  return out;
}

/** O mesmo nome com um número no fim, sem passar do tamanho máximo: "joao.macamo" + 7 → "joao.macamo7". */
export function withNumber(username: string, n: number): string {
  const suffix = String(n);
  const root = username
    .slice(0, USERNAME_MAX_LENGTH - suffix.length)
    .replace(/[._]+$/, '');
  return `${root}${suffix}`;
}
