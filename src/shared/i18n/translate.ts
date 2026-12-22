import { EN, EN_VALUES } from './en';

/** The languages the app speaks. Portuguese is the source and the default. */
export const LANGUAGES = ['pt', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * The language a request asks for, from its Accept-Language header: English
 * when the first language named is English, Portuguese otherwise.
 */
export function languageFrom(
  header: string | string[] | undefined | null,
): Language {
  const value = Array.isArray(header) ? header[0] : header;
  const first = (value ?? '').split(',')[0].trim().toLowerCase();
  return first === 'en' || first.startsWith('en-') ? 'en' : 'pt';
}

/** Whether a request named a language at all (a missing header says nothing). */
export function namesLanguage(
  header: string | string[] | undefined | null,
): boolean {
  const value = Array.isArray(header) ? header[0] : header;
  return !!value && value.trim().length > 0;
}

type Pattern = { regex: RegExp; english: string; literal: number };

let patterns: Pattern[] | null = null;

/**
 * Keys with {0}, {1}… become anchored patterns, the longest literal text
 * first, so the most specific message wins.
 */
function compiledPatterns(): Pattern[] {
  if (patterns) return patterns;
  patterns = Object.entries(EN)
    .filter(([key]) => /\{\d+\}/.test(key))
    .map(([key, english]) => {
      const parts = key.split(/\{(\d+)\}/);
      let source = '';
      const order: number[] = [];
      parts.forEach((part, i) => {
        if (i % 2 === 0) source += part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        else {
          order.push(Number(part));
          source += '([\\s\\S]*?)';
        }
      });
      // The template's holes in the order they appear, mapped to their index.
      const english2 = english.replace(
        /\{(\d+)\}/g,
        (_, n: string) => `{${order.indexOf(Number(n))}}`,
      );
      return {
        regex: new RegExp(`^${source}$`),
        english: english2,
        literal: parts.filter((_, i) => i % 2 === 0).join('').length,
      };
    })
    .sort((a, b) => b.literal - a.literal);
  return patterns;
}

const WEEKDAYS: Record<string, string> = {
  'segunda-feira': 'Monday',
  'terça-feira': 'Tuesday',
  'quarta-feira': 'Wednesday',
  'quinta-feira': 'Thursday',
  'sexta-feira': 'Friday',
  sábado: 'Saturday',
  domingo: 'Sunday',
};
const MONTHS: Record<string, string> = {
  janeiro: 'January',
  fevereiro: 'February',
  março: 'March',
  abril: 'April',
  maio: 'May',
  junho: 'June',
  julho: 'July',
  agosto: 'August',
  setembro: 'September',
  outubro: 'October',
  novembro: 'November',
  dezembro: 'December',
};

/**
 * A value put into a message: a fixed phrase is translated, a date or an
 * amount the server wrote the Portuguese way is rewritten, and anything else
 * (a name, a title someone typed) stays as it is.
 */
function englishValue(value: string): string {
  if (!value) return value;
  const fixed = EN[value] ?? EN_VALUES[value];
  if (fixed !== undefined) return fixed;

  // "quinta-feira, 24 de dezembro às 10:00" → "Thursday 24 December at 10:00"
  const date =
    /^([a-zçáéíóúâêôã-]+), (\d{1,2}) de ([a-zç]+) às (\d{2}:\d{2})$/i.exec(
      value,
    );
  if (
    date &&
    WEEKDAYS[date[1].toLowerCase()] &&
    MONTHS[date[3].toLowerCase()]
  ) {
    return `${WEEKDAYS[date[1].toLowerCase()]} ${date[2]} ${MONTHS[date[3].toLowerCase()]} at ${date[4]}`;
  }

  // "12 700,50 MZN" → "MZN 12,700.50"
  const money = /^(\d{1,3}(?:[\s\u00a0\u202f]\d{3})*|\d+),(\d{2}) MZN$/.exec(
    value,
  );
  if (money) {
    const whole = money[1]
      .replace(/[\s\u00a0\u202f]/g, '')
      .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `MZN ${whole}.${money[2]}`;
  }

  return translatePattern(value) ?? value;
}

function translatePattern(
  text: string,
  accept: (pattern: Pattern, match: RegExpExecArray) => boolean = () => true,
): string | null {
  for (const pattern of compiledPatterns()) {
    const match = pattern.regex.exec(text);
    if (match && accept(pattern, match)) {
      return pattern.english.replace(/\{(\d+)\}/g, (_, n: string) =>
        englishValue(match[Number(n) + 1] ?? ''),
      );
    }
  }
  return null;
}

/**
 * A message in the person's language. Messages are written in Portuguese;
 * for English, the catalogue is searched for the text itself, then for the
 * template that built it. A text the catalogue doesn't know stays as it is.
 */
export function translate(text: string, language: Language): string {
  if (language === 'pt' || !text) return text;
  return EN[text] ?? translatePattern(text) ?? text;
}

/**
 * Fields inside a response that hold a text the server wrote, such as why
 * an account can't be deleted or how a dispute ended. A nested `message` is
 * left alone: there it is what someone typed (a quote, a visit request).
 */
const NESTED_TEXT_KEYS = new Set(['label', 'reason', 'resolution']);

/**
 * Those fields can also hold text people typed (a cancellation reason), so
 * a template may match them only with this much fixed text, enough that a
 * typed sentence won't match one by chance, or when what fills its holes is
 * only numbers ("2 estadias em curso").
 */
const NESTED_MIN_LITERAL = 20;
const nestedMatch = (pattern: Pattern, match: RegExpExecArray) =>
  pattern.literal >= NESTED_MIN_LITERAL ||
  match.slice(1).every((value) => /^\d+$/.test(value));
const MAX_DEPTH = 8;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

type BodyOptions = {
  /** Keep `name` as stored even when there is a `nameEn` (screens that edit names). */
  storedNames?: boolean;
};

function translateNested(
  value: unknown,
  depth: number,
  options: BodyOptions,
): unknown {
  if (depth > MAX_DEPTH) return value;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const next = translateNested(item, depth + 1, options);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? out : value;
  }
  if (!isPlainObject(value)) return value;

  let out: Record<string, unknown> | null = null;
  // Something people named in both languages (a category): its English
  // name replaces the Portuguese one.
  if (
    !options.storedNames &&
    typeof value.name === 'string' &&
    typeof value.nameEn === 'string' &&
    value.nameEn.trim()
  ) {
    out = { ...value, name: value.nameEn };
  }
  for (const [key, item] of Object.entries(value)) {
    let next: unknown = item;
    if (typeof item === 'string' && NESTED_TEXT_KEYS.has(key)) {
      next = EN[item] ?? translatePattern(item, nestedMatch) ?? item;
    } else if (typeof item === 'object' && item !== null) {
      next = translateNested(item, depth + 1, options);
    }
    if (next !== item) {
      out ??= { ...value };
      out[key] = next;
    }
  }
  return out ?? value;
}

/**
 * A response body in the person's language: its `message`, and the texts
 * the server wrote inside it. The body itself isn't changed; parts that need
 * a translation are copied. Anything that isn't a plain object (a file, a
 * Date, a Decimal) passes through as it is.
 */
export function translateBody<T>(
  body: T,
  language: Language,
  options: BodyOptions = {},
): T {
  if (language === 'pt' || !isPlainObject(body)) return body;
  const nested = translateNested(body, 0, options) as Record<string, unknown>;
  if (typeof nested.message !== 'string') return nested as T;
  const message = translate(nested.message, language);
  if (message === nested.message) return nested as T;
  return { ...nested, message } as T;
}
