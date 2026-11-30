import { readdirSync, readFileSync } from 'fs';
import { join, relative, sep } from 'path';

const SRC = join(__dirname, '..', '..');
const ESCROW = 'modules/payments/services/escrow.service.ts';

interface SourceFile {
  path: string;
  source: string;
}

/** Os ficheiros de produção, com o caminho a partir de `src`. */
function productionFiles(dir = SRC): SourceFile[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);

    if (entry.isDirectory()) {
      return productionFiles(full);
    }
    if (!/\.ts$/.test(entry.name) || /\.(spec|testing)\.ts$/.test(entry.name)) {
      return [];
    }

    return [
      {
        path: relative(SRC, full).split(sep).join('/'),
        source: readFileSync(full, 'utf8'),
      },
    ];
  });
}

const filesWhere = (matches: (source: string) => boolean) =>
  productionFiles()
    .filter(({ source }) => matches(source))
    .map(({ path }) => path)
    .sort();

/** O texto do parêntese ou da chaveta que abre em `from`, até ao seu par. */
function balanced(source: string, from: number): string {
  const open = source[from];
  const close = open === '(' ? ')' : '}';
  let depth = 0;

  for (let at = from; at < source.length; at += 1) {
    if (source[at] === open) depth += 1;
    if (source[at] === close) depth -= 1;
    if (depth === 0) return source.slice(from, at + 1);
  }

  return source.slice(from);
}

/** Uma escrita em `Payment` que mexe no estado do pagamento ou da caução. */
function writesPaymentState(source: string): boolean {
  const writes = source.matchAll(/payment\.(?:update|updateMany|upsert)\(/g);

  for (const write of writes) {
    const args = balanced(source, write.index + write[0].length - 1);
    const data = args.indexOf('data:');

    if (
      data >= 0 &&
      /\b(?:status|depositStatus)\b/.test(
        balanced(args, args.indexOf('{', data)),
      )
    ) {
      return true;
    }
  }

  return false;
}

// O ledger, os payouts e o estado do pagamento só andam juntos se houver um
// único sítio a mexer nos três. Quando um destes testes falha, o caminho novo
// tem de pedir a transição ao cofre em vez de a montar à mão.
describe('Who moves the money', () => {
  it('only the escrow uses the ledger', () => {
    expect(filesWhere((source) => /\bLedgerService\b/.test(source))).toEqual([
      'modules/payments/payments.module.ts',
      ESCROW,
      'modules/payments/services/ledger.service.ts',
    ]);
  });

  it('only the escrow creates payouts', () => {
    expect(filesWhere((source) => /\.createPending\(/.test(source))).toEqual([
      ESCROW,
    ]);
    expect(
      filesWhere((source) => /payout\.create(?:Many)?\(/.test(source)),
    ).toEqual(['modules/payments/services/payouts.service.ts']);
  });

  it('only the escrow changes the state of a payment or of its deposit', () => {
    expect(filesWhere(writesPaymentState)).toEqual([ESCROW]);
  });
});
