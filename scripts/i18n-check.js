#!/usr/bin/env node
/*
 * Checks that every Portuguese text the server shows people has an English
 * version in src/shared/i18n/en.ts.
 *
 *   npm run i18n:check             → report; exit 1 if something is missing
 *   npm run i18n:check -- --keys   → the missing texts as JSON (text → where)
 *   npm run i18n:check -- --all    → every text found, as JSON
 *
 * A text is a string or template literal in an error, a response or
 * validation message, a push notification, or a constant that ends up in one.
 * In a template, each ${…} becomes {0}, {1}… in order: the same key the
 * translator matches at run time. API documentation (Swagger) and logs are
 * left out: people using the app never see them.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const EN_FILE = path.join(SRC, 'shared/i18n/en.ts');

// Files whose texts only developers or the server itself read. Single texts
// like that are listed in NOT_SHOWN in src/shared/i18n/en.ts.
const SKIP_FILES = [
  'main.ts',
  'shared/config/env.validation.ts',
  'shared/i18n/en.ts',
  'modules/payments/reconciliation.ts',
  'modules/payments/reconciliation-alerts.ts',
  'modules/payments/providers/payment-provider.contract.ts',
  'modules/payments/providers/provider.factory.ts',
  'modules/payments/providers/simulator.provider.ts',
  'modules/payments/schedulers/payment-operations.scheduler.ts',
];

const PT_WORDS =
  /[ãõçáéíóúâêôàÁÉÍÓÚÂÊÔÃÕÇ]|\b(não|de|do|da|dos|das|para|com|um|uma|já|foi|está|ou|ao|no|na|em|se|que|sem|por|pela|pelo|sua|seu)\b/i;
const IDENTIFIER = /^[A-Za-z0-9_.:/-]*$/; // codes, keys, paths: never shown as text

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.ts') && !name.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

/** The key of a string or template literal: ${…} → {0}, {1}… */
function keyOf(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    return node.text;
  if (ts.isTemplateExpression(node))
    return (
      node.head.text +
      node.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join('')
    );
  return null;
}

/** Where a text is used, from the closest telling ancestor. */
function contextOf(node, sf) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isDecorator(p)) {
      const name = p.expression.getText(sf).split('(')[0];
      return /^Api/.test(name) ? 'swagger' : 'validator';
    }
    if (ts.isNewExpression(p) && /Exception$/.test(p.expression.getText(sf)))
      return 'error';
    if (ts.isCallExpression(p)) {
      const callee = p.expression.getText(sf);
      if (/(^|\.)(logger|console)\.|Logger\b/.test(callee)) return 'log';
      if (/ApiErrors\.|^(writeConflict|referenceAlreadyUsed)$/.test(callee))
        return 'error';
    }
    if (ts.isPropertyAssignment(p)) {
      const name = p.name.getText(sf);
      if (name === 'title' || name === 'body') return 'push';
      if (name === 'message') return 'message';
      if (name === 'description' || name === 'summary') continue;
    }
    if (ts.isSourceFile(p)) return 'other';
  }
  return 'other';
}

function insideTemplateSpan(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isTemplateSpan(p)) return true;
    if (ts.isStatement(p) || ts.isSourceFile(p)) return false;
  }
  return false;
}

function collect() {
  const found = new Map(); // key → { where, context }
  for (const file of walk(SRC)) {
    const rel = path.relative(SRC, file);
    if (SKIP_FILES.includes(rel)) continue;
    const sf = ts.createSourceFile(
      file,
      fs.readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const visit = (node) => {
      const key = keyOf(node);
      if (key !== null && /[A-Za-zÀ-ú]/.test(key)) {
        const context = contextOf(node, sf);
        const shown = ['error', 'message', 'push', 'validator'].includes(
          context,
        );
        const isText =
          context !== 'swagger' &&
          context !== 'log' &&
          !(ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) &&
          !ts.isElementAccessExpression(node.parent) &&
          !(ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
          (PT_WORDS.test(key) ||
            ((shown || insideTemplateSpan(node)) && !IDENTIFIER.test(key)));
        if (isText && !found.has(key)) {
          const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          found.set(key, { where: `src/${rel}:${line}`, context });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

/** EN (the catalogue) and NOT_SHOWN (texts left in Portuguese on purpose). */
function readEnglish() {
  const en = new Map();
  const notShown = new Set();
  if (!fs.existsSync(EN_FILE)) return { en, notShown };
  const sf = ts.createSourceFile(
    EN_FILE,
    fs.readFileSync(EN_FILE, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  for (const statement of sf.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const d of statement.declarationList.declarations) {
      const name = d.name.getText(sf);
      const init = d.initializer;
      if (name === 'EN' && init && ts.isObjectLiteralExpression(init)) {
        for (const p of init.properties) {
          if (!ts.isPropertyAssignment(p)) continue;
          const k = ts.isStringLiteral(p.name) ? p.name.text : p.name.getText(sf);
          const v = keyOf(p.initializer);
          if (v !== null) en.set(k, v);
        }
      }
      if (name === 'NOT_SHOWN' && init && ts.isArrayLiteralExpression(init)) {
        for (const e of init.elements) {
          const v = keyOf(e);
          if (v !== null) notShown.add(v);
        }
      }
    }
  }
  return { en, notShown };
}

const found = collect();
const { en, notShown } = readEnglish();
for (const k of notShown) found.delete(k);

if (process.argv.includes('--all')) {
  console.log(JSON.stringify(Object.fromEntries(found), null, 1));
  process.exit(0);
}

const missing = [...found.keys()].filter((k) => !en.has(k));
const unused = [...en.keys()].filter((k) => !found.has(k));
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
const mismatched = [...en.keys()].filter(
  (k) => found.has(k) && holes(k) !== holes(en.get(k)),
);

if (process.argv.includes('--keys')) {
  const out = {};
  for (const k of missing) out[k] = found.get(k).where;
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}

console.log(`${found.size} texts, ${en.size} English translations.`);
if (missing.length)
  console.log(
    `\nMissing English (${missing.length}):\n` +
      missing.map((k) => `  ${found.get(k).where}  ${JSON.stringify(k)}`).join('\n'),
  );
if (mismatched.length)
  console.log(
    `\nPlaceholders differ (${mismatched.length}):\n` +
      mismatched.map((k) => `  ${JSON.stringify(k)} → ${JSON.stringify(en.get(k))}`).join('\n'),
  );
if (unused.length)
  console.log(
    `\nNot used any more (${unused.length}):\n` +
      unused.map((k) => `  ${JSON.stringify(k)}`).join('\n'),
  );
process.exit(missing.length || mismatched.length ? 1 : 0);
