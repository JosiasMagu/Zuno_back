import { ForbiddenException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';

/**
 * Defesa em profundidade: além do RolesGuard no controller, as operações de
 * admin revalidam o papel na base de dados.
 */
export async function assertAdmin(
  prisma: Pick<Prisma.TransactionClient, 'user'>,
  userId: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  if (user?.role !== UserRole.ADMIN) {
    throw new ForbiddenException(
      'Não tens permissão para executar esta operação.',
    );
  }
}
