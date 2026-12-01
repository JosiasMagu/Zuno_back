import * as bcrypt from 'bcrypt';
import { CategoryKind, UserRole } from '@prisma/client';
import { getTestPrisma } from './db';

export const TEST_PASSWORD = 'TestPass@2026!';

/** Hash da password dos utilizadores de teste, com o custo que os testes usam. */
export function hashTestPassword(): Promise<string> {
  return bcrypt.hash(TEST_PASSWORD, Number(process.env.PASSWORD_HASH_ROUNDS));
}

export interface TestUserSeed {
  id: string;
  phone: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface TestCategorySeed {
  id: string;
  slug: string;
  name: string;
}

export interface TestSeedResult {
  admin: TestUserSeed;
  provider: TestUserSeed;
  client: TestUserSeed;
  categories: {
    construcao: TestCategorySeed;
    electricidade: TestCategorySeed;
  };
}

export async function seedMinimalTestData(): Promise<TestSeedResult> {
  const prisma = getTestPrisma();
  const passwordHash = await hashTestPassword();

  const admin = await prisma.user.create({
    data: {
      phone: '+258840000900',
      email: 'admin-e2e@zuno.co.mz',
      name: 'Admin E2E',
      username: 'admin.e2e',
      passwordHash,
      role: UserRole.ADMIN,
      isVerified: true,
      isActive: true,
    },
  });

  const provider = await prisma.user.create({
    data: {
      phone: '+258840000901',
      email: 'provider-e2e@zuno.co.mz',
      name: 'Provider E2E',
      username: 'provider.e2e',
      passwordHash,
      role: UserRole.PROVIDER,
      isVerified: true,
      isActive: true,
    },
  });

  const client = await prisma.user.create({
    data: {
      phone: '+258840000902',
      email: 'client-e2e@zuno.co.mz',
      name: 'Client E2E',
      username: 'client.e2e',
      passwordHash,
      role: UserRole.CLIENT,
      isVerified: true,
      isActive: true,
    },
  });

  const construcao = await prisma.category.create({
    data: {
      slug: 'construcao-e2e',
      name: 'Construção (e2e)',
      isActive: true,
      kind: CategoryKind.EQUIPMENT,
    },
  });

  const electricidade = await prisma.category.create({
    data: {
      slug: 'electricidade-e2e',
      name: 'Electricidade (e2e)',
      isActive: true,
      kind: CategoryKind.SERVICE,
    },
  });

  return {
    admin: {
      id: admin.id,
      phone: admin.phone,
      email: admin.email!,
      name: admin.name,
      role: admin.role,
    },
    provider: {
      id: provider.id,
      phone: provider.phone,
      email: provider.email!,
      name: provider.name,
      role: provider.role,
    },
    client: {
      id: client.id,
      phone: client.phone,
      email: client.email!,
      name: client.name,
      role: client.role,
    },
    categories: {
      construcao: {
        id: construcao.id,
        slug: construcao.slug,
        name: construcao.name,
      },
      electricidade: {
        id: electricidade.id,
        slug: electricidade.slug,
        name: electricidade.name,
      },
    },
  };
}
