import { runInTransaction, txOf } from './prisma-transaction.testing';

const makePrisma = () => ({
  payment: { findUnique: jest.fn(), update: jest.fn() },
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
});

describe('runInTransaction', () => {
  let prisma: ReturnType<typeof makePrisma>;

  beforeEach(() => {
    prisma = makePrisma();
  });

  it('entrega um tx que responde com o que o teste preparou no prisma', async () => {
    prisma.payment.findUnique.mockResolvedValue({ id: 'pagamento-1' });

    const found = await runInTransaction(prisma, (tx) =>
      tx.payment.findUnique({ where: { id: 'pagamento-1' } }),
    );

    expect(found).toEqual({ id: 'pagamento-1' });
    expect(prisma.payment.findUnique).toHaveBeenCalledTimes(1);
  });

  it('falha quando o código escreve pelo prisma com a transacção aberta', async () => {
    const work = async () => {
      await prisma.payment.update({ where: { id: 'pagamento-1' }, data: {} });
    };

    await expect(runInTransaction(prisma, work)).rejects.toThrow(
      'Chamado fora da transacção: payment.update.',
    );
  });

  it('também apanha uma consulta em SQL feita pelo prisma', async () => {
    const work = async () => {
      await prisma.$queryRaw`SELECT 1`;
    };

    await expect(runInTransaction(prisma, work)).rejects.toThrow('$queryRaw');
  });

  it('aponta a chamada fora da transacção mesmo quando o trabalho falha depois', async () => {
    const work = async () => {
      await prisma.payment.update({ where: { id: 'pagamento-1' }, data: {} });
      throw new Error('regra de negócio');
    };

    await expect(runInTransaction(prisma, work)).rejects.toThrow(
      'Chamado fora da transacção',
    );
  });

  it('deixa passar o erro do trabalho quando tudo foi pelo tx', async () => {
    const failure = new Error('regra de negócio');

    await expect(
      runInTransaction(prisma, async (tx) => {
        await tx.payment.update({ where: { id: 'pagamento-1' }, data: {} });
        throw failure;
      }),
    ).rejects.toBe(failure);
  });

  it('não conta o que o código chamou antes de abrir a transacção', async () => {
    await prisma.payment.findUnique({ where: { id: 'pagamento-1' } });

    await expect(
      runInTransaction(prisma, (tx) => tx.payment.update({ data: {} })),
    ).resolves.toBeUndefined();
  });

  it('duas transacções em simultâneo não se acusam uma à outra', async () => {
    const work = async (tx: typeof prisma) => {
      await tx.payment.findUnique({ where: { id: 'pagamento-1' } });
      await tx.payment.update({ data: {} });
    };

    await expect(
      Promise.all([
        runInTransaction(prisma, work),
        runInTransaction(prisma, work),
      ]),
    ).resolves.toEqual([undefined, undefined]);
  });
});

describe('txOf', () => {
  it('reconhece o tx de uma transacção e recusa o próprio prisma', async () => {
    const prisma = makePrisma();
    const collaborator = jest.fn();

    await runInTransaction(prisma, (tx) => {
      collaborator('dentro', tx);
      collaborator('fora', prisma);
    });

    expect(collaborator).toHaveBeenCalledWith('dentro', txOf(prisma));
    expect(collaborator).not.toHaveBeenCalledWith('fora', txOf(prisma));
  });

  it('não confunde o tx de outro cliente', async () => {
    const prisma = makePrisma();
    const other = makePrisma();
    const collaborator = jest.fn();

    await runInTransaction(other, (tx) => collaborator(tx));

    expect(collaborator).not.toHaveBeenCalledWith(txOf(prisma));
  });
});
