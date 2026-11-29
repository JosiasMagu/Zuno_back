import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';

import {
  assertMayReopenListings,
  editorOf,
  managerRoleOf,
  promoteToProvider,
  publisherOf,
  publishesWithoutReview,
} from './listing-access';

const OWNER_ID = 'dono-1';
const ADMIN_ID = 'admin-1';
const STRANGER_ID = 'outro-1';
const FORBIDDEN = 'Não tens permissão para editar este anúncio.';

const NOW = new Date('2030-06-01T10:00:00.000Z');
const TOMORROW = new Date('2030-06-02T10:00:00.000Z');
const YESTERDAY = new Date('2030-05-31T10:00:00.000Z');

const user = { findUnique: jest.fn(), update: jest.fn() };
const prisma = { user } as unknown as Pick<Prisma.TransactionClient, 'user'>;
const verifications = { isVerified: jest.fn() };

beforeEach(() => {
  jest.resetAllMocks();
  // O relógio falso do Jest só aceita o instante em milissegundos.
  jest.useFakeTimers().setSystemTime(NOW.getTime());
  verifications.isVerified.mockResolvedValue(false);
});

afterEach(() => {
  jest.useRealTimers();
  delete process.env.AUTO_APPROVE_EQUIPMENT;
  delete process.env.AUTO_APPROVE_SERVICES;
});

describe('managerRoleOf', () => {
  it('devolve o papel do dono do anúncio', async () => {
    user.findUnique.mockResolvedValue({
      id: OWNER_ID,
      role: UserRole.PROVIDER,
    });

    await expect(
      managerRoleOf(prisma, OWNER_ID, OWNER_ID, FORBIDDEN),
    ).resolves.toBe(UserRole.PROVIDER);
  });

  it('deixa um admin gerir o anúncio de outra conta', async () => {
    user.findUnique.mockResolvedValue({ id: ADMIN_ID, role: UserRole.ADMIN });

    await expect(
      managerRoleOf(prisma, ADMIN_ID, OWNER_ID, FORBIDDEN),
    ).resolves.toBe(UserRole.ADMIN);
  });

  it('recusa quem não é o dono, com a mensagem de quem chama', async () => {
    user.findUnique.mockResolvedValue({
      id: STRANGER_ID,
      role: UserRole.PROVIDER,
    });

    await expect(
      managerRoleOf(prisma, STRANGER_ID, OWNER_ID, FORBIDDEN),
    ).rejects.toThrow(new ForbiddenException(FORBIDDEN));
  });

  it('responde 404 quando a conta de quem pede já não existe', async () => {
    user.findUnique.mockResolvedValue(null);

    await expect(
      managerRoleOf(prisma, OWNER_ID, OWNER_ID, FORBIDDEN),
    ).rejects.toThrow(NotFoundException);
  });
});

describe('publishesWithoutReview', () => {
  it('passa pela revisão quem não é verificado', async () => {
    await expect(
      publishesWithoutReview(verifications, 'equipment', OWNER_ID),
    ).resolves.toBe(false);
  });

  it('publica sem revisão um provider verificado', async () => {
    verifications.isVerified.mockResolvedValue(true);

    await expect(
      publishesWithoutReview(verifications, 'service', OWNER_ID),
    ).resolves.toBe(true);
  });

  it('a auto-aprovação de um tipo de anúncio não vale para o outro', async () => {
    process.env.AUTO_APPROVE_EQUIPMENT = 'true';

    await expect(
      publishesWithoutReview(verifications, 'equipment', OWNER_ID),
    ).resolves.toBe(true);
    await expect(
      publishesWithoutReview(verifications, 'service', OWNER_ID),
    ).resolves.toBe(false);
  });
});

describe('editorOf', () => {
  it('um admin é admin, sem se ir ver se o dono é verificado', async () => {
    await expect(
      editorOf(verifications, 'equipment', UserRole.ADMIN, OWNER_ID),
    ).resolves.toBe('admin');
    expect(verifications.isVerified).not.toHaveBeenCalled();
  });

  it('um dono verificado é de confiança', async () => {
    verifications.isVerified.mockResolvedValue(true);

    await expect(
      editorOf(verifications, 'service', UserRole.PROVIDER, OWNER_ID),
    ).resolves.toBe('trusted-owner');
  });

  it('qualquer outro dono é só dono', async () => {
    await expect(
      editorOf(verifications, 'service', UserRole.PROVIDER, OWNER_ID),
    ).resolves.toBe('owner');
  });
});

describe('publisherOf', () => {
  it('devolve a conta de quem vai publicar', async () => {
    const account = { role: UserRole.CLIENT, listingsSuspendedUntil: null };
    user.findUnique.mockResolvedValue(account);

    await expect(publisherOf(prisma, OWNER_ID)).resolves.toBe(account);
  });

  it('recusa quem tem os anúncios suspensos por strikes', async () => {
    user.findUnique.mockResolvedValue({
      role: UserRole.PROVIDER,
      listingsSuspendedUntil: TOMORROW,
    });

    await expect(publisherOf(prisma, OWNER_ID)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('deixa publicar quando a suspensão já acabou', async () => {
    user.findUnique.mockResolvedValue({
      role: UserRole.PROVIDER,
      listingsSuspendedUntil: YESTERDAY,
    });

    await expect(publisherOf(prisma, OWNER_ID)).resolves.toMatchObject({
      role: UserRole.PROVIDER,
    });
  });
});

describe('promoteToProvider', () => {
  it('passa um cliente a provider', async () => {
    await promoteToProvider(prisma, OWNER_ID, { role: UserRole.CLIENT });

    expect(user.update).toHaveBeenCalledWith({
      where: { id: OWNER_ID },
      data: { role: UserRole.PROVIDER },
    });
  });

  it.each([UserRole.PROVIDER, UserRole.ADMIN])(
    'não mexe numa conta %s',
    async (role) => {
      await promoteToProvider(prisma, OWNER_ID, { role });

      expect(user.update).not.toHaveBeenCalled();
    },
  );
});

describe('assertMayReopenListings', () => {
  const SUSPENDED = 'Os teus anúncios estão suspensos.';

  it('recusa o dono suspenso, com a mensagem de quem chama', async () => {
    user.findUnique.mockResolvedValue({ listingsSuspendedUntil: TOMORROW });

    await expect(
      assertMayReopenListings(prisma, OWNER_ID, UserRole.PROVIDER, SUSPENDED),
    ).rejects.toThrow(new ForbiddenException(SUSPENDED));
  });

  it('deixa o dono reabrir quando a suspensão já acabou', async () => {
    user.findUnique.mockResolvedValue({ listingsSuspendedUntil: YESTERDAY });

    await expect(
      assertMayReopenListings(prisma, OWNER_ID, UserRole.PROVIDER, SUSPENDED),
    ).resolves.toBeUndefined();
  });

  it('deixa um admin reabrir por ele, sem ir ver a suspensão', async () => {
    await expect(
      assertMayReopenListings(prisma, OWNER_ID, UserRole.ADMIN, SUSPENDED),
    ).resolves.toBeUndefined();
    expect(user.findUnique).not.toHaveBeenCalled();
  });
});
