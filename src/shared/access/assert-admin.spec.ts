import { ForbiddenException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';

import { assertAdmin } from './assert-admin';

const findUnique = jest.fn();
const prisma = { user: { findUnique } } as unknown as Pick<
  Prisma.TransactionClient,
  'user'
>;

describe('assertAdmin', () => {
  beforeEach(() => findUnique.mockReset());

  it('deixa passar um admin', async () => {
    findUnique.mockResolvedValue({ role: UserRole.ADMIN });

    await expect(assertAdmin(prisma, 'admin-1')).resolves.toBeUndefined();
  });

  it.each([UserRole.CLIENT, UserRole.PROVIDER])(
    'recusa uma conta %s',
    async (role) => {
      findUnique.mockResolvedValue({ role });

      await expect(assertAdmin(prisma, 'conta-1')).rejects.toThrow(
        ForbiddenException,
      );
    },
  );

  it('recusa uma conta que já não existe', async () => {
    findUnique.mockResolvedValue(null);

    await expect(assertAdmin(prisma, 'conta-apagada')).rejects.toThrow(
      ForbiddenException,
    );
  });
});
