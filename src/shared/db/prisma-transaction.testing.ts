/**
 * Corre `work` como o `$transaction` do Prisma, para os testes unitários.
 *
 * O `tx` que `work` recebe usa os mesmos mocks do `prisma`, por isso o teste
 * prepara as respostas como sempre. O que muda é que o teste falha quando,
 * com a transacção aberta, o código chama o `prisma` em vez do `tx`: essa
 * leitura ou escrita ficava fora da transacção e não se repetia com ela.
 */

/** Quantas vezes cada mock foi chamado através de um `tx`. */
const callsThroughTx = new WeakMap<jest.Mock, number>();

/** De que `prisma` nasceu cada `tx` entregue por `runInTransaction`. */
const originOfTx = new WeakMap<object, object>();

/**
 * Para as asserções: o valor recebido é o `tx` de uma transacção sobre este
 * `prisma`, e não o próprio `prisma`. Serve para provar que um colaborador
 * (auditoria, ledger) escreveu dentro da transacção.
 */
export function txOf(prisma: object): unknown {
  return {
    $$typeof: Symbol.for('jest.asymmetricMatcher'),
    asymmetricMatch: (received: unknown) =>
      typeof received === 'object' &&
      received !== null &&
      originOfTx.get(received) === prisma,
    toString: () => 'txOf',
    toAsymmetricMatcher: () => 'txOf(prisma)',
  };
}

const callsOutsideTx = (mock: jest.Mock) =>
  mock.mock.calls.length - (callsThroughTx.get(mock) ?? 0);

/** Os mocks de um cliente simulado, com o nome que aparece na falha. */
function mocksOf(prisma: object): Array<[name: string, mock: jest.Mock]> {
  const found: Array<[string, jest.Mock]> = [];

  for (const [key, value] of Object.entries(prisma) as [string, unknown][]) {
    if (key === '$transaction') {
      continue;
    }

    if (jest.isMockFunction(value)) {
      found.push([key, value]);
    } else if (value && typeof value === 'object') {
      for (const [method, mock] of Object.entries(value)) {
        if (jest.isMockFunction(mock)) {
          found.push([`${key}.${method}`, mock]);
        }
      }
    }
  }

  return found;
}

/** A mesma forma de `target`, a contar cada chamada como feita pelo `tx`. */
function throughTx<T extends object>(target: T): T {
  return new Proxy(target, {
    get(owner, property, receiver) {
      const value: unknown = Reflect.get(owner, property, receiver);

      if (jest.isMockFunction(value)) {
        return (...args: unknown[]): unknown => {
          callsThroughTx.set(value, (callsThroughTx.get(value) ?? 0) + 1);
          return value(...args);
        };
      }

      return value && typeof value === 'object' ? throughTx(value) : value;
    },
  });
}

export async function runInTransaction<P extends object, T>(
  prisma: P,
  work: (tx: P) => Promise<T> | T,
): Promise<T> {
  const mocks = mocksOf(prisma);
  const outsideBefore = mocks.map(([, mock]) => callsOutsideTx(mock));

  const tx = throughTx(prisma);
  originOfTx.set(tx, prisma);

  let outcome: { value: T } | { error: unknown };
  try {
    outcome = { value: await work(tx) };
  } catch (error) {
    outcome = { error };
  }

  const strayed = mocks
    .filter(([, mock], index) => callsOutsideTx(mock) > outsideBefore[index])
    .map(([name]) => name);

  if (strayed.length > 0) {
    throw new Error(
      `Chamado fora da transacção: ${strayed.join(', ')}. Dentro de $transaction usa-se o tx, e não o this.prisma.`,
    );
  }

  if ('error' in outcome) {
    throw outcome.error;
  }

  return outcome.value;
}
