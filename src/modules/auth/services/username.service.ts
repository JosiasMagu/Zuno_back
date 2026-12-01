import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomInt } from 'node:crypto';

import { ApiException } from '../../../common/exceptions/api.exception';
import { ErrorCode } from '../../../common/exceptions/error-codes';
import { PrismaService } from '../../../shared/db/prisma.service';
import {
  isReservedUsername,
  normalizeUsername,
  slugifyUsername,
  UsernameProblem,
  usernameCandidates,
  usernameProblem,
  usernameProblemMessage,
  withNumber,
} from '../username';

/** Quantas sugestões se devolvem quando o nome pedido não serve. */
export const USERNAME_SUGGESTIONS = 4;

export interface UsernameCheck {
  username: string;
  available: boolean;
  reason: UsernameProblem | 'TAKEN' | null;
  message: string;
  suggestions: string[];
}

/** A raiz usada quando nem o texto nem o nome dão nada aproveitável. */
const FALLBACK_ROOT = 'utilizador';

export function isUsernameUniqueViolation(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }
  const target = (error.meta as { target?: unknown } | undefined)?.target;
  if (Array.isArray(target)) {
    return target.includes('username');
  }
  return typeof target === 'string' && target.includes('username');
}

/**
 * Nomes de utilizador: se um está livre, e que alternativas livres há
 * quando não está. As regras de formato estão em ../username.ts.
 */
@Injectable()
export class UsernameService {
  constructor(private readonly prisma: PrismaService) {}

  /** Está livre? Quando não está, diz porquê e sugere alternativas livres. */
  async check(
    typed: string,
    name?: string,
    exceptUserId?: string,
  ): Promise<UsernameCheck> {
    const username = normalizeUsername(typed);
    const problem = usernameProblem(username);

    if (!problem && !(await this.isTaken(username, exceptUserId))) {
      return {
        username,
        available: true,
        reason: null,
        message: `@${username} está livre.`,
        suggestions: [],
      };
    }

    const reason = problem ?? 'TAKEN';
    return {
      username,
      available: false,
      reason,
      message: usernameProblemMessage(reason),
      suggestions: await this.suggest(typed, name),
    };
  }

  /** Já é de outra conta? */
  async isTaken(username: string, exceptUserId?: string): Promise<boolean> {
    const owner = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    return !!owner && owner.id !== exceptUserId;
  }

  /**
   * Até `limit` nomes livres, parecidos com o que se escreveu e com o nome
   * da pessoa. Primeiro as combinações naturais; se não chegarem, as mesmas
   * com um número no fim.
   */
  async suggest(
    typed: string,
    name = '',
    limit = USERNAME_SUGGESTIONS,
  ): Promise<string[]> {
    const typedNormalized = normalizeUsername(typed);
    const candidates = usernameCandidates(typed, name).filter(
      (candidate) => candidate !== typedNormalized,
    );
    const free = await this.freeAmong(candidates);
    if (free.length >= limit) {
      return free.slice(0, limit);
    }

    const typedSlug = slugifyUsername(typedNormalized);
    const root =
      candidates[0] ??
      ((!isReservedUsername(typedSlug) && typedSlug) ||
        slugifyUsername(name) ||
        FALLBACK_ROOT);
    const numbered = this.numbered(root).filter(
      (candidate) => !free.includes(candidate) && candidate !== typedNormalized,
    );
    const freeNumbered = await this.freeAmong(numbered);

    return [...free, ...freeNumbered].slice(0, limit);
  }

  /** Um nome livre para uma conta que não escolheu nenhum (apps antigas). */
  async generateFor(name: string): Promise<string> {
    const [first] = await this.suggest(
      slugifyUsername(name) || FALLBACK_ROOT,
      name,
      1,
    );
    return first ?? withNumber(FALLBACK_ROOT, randomInt(1000, 99999));
  }

  /** O 409 de um nome que já existe, com alternativas livres. */
  async takenError(typed: string, name?: string): Promise<ApiException> {
    return new ApiException(
      ErrorCode.CONFLICT,
      usernameProblemMessage('TAKEN'),
      HttpStatus.CONFLICT,
      { suggestions: await this.suggest(typed, name) },
    );
  }

  /** Os candidatos que nenhuma conta usa, pela mesma ordem. Uma só consulta. */
  private async freeAmong(candidates: string[]): Promise<string[]> {
    if (!candidates.length) {
      return [];
    }
    const taken = await this.prisma.user.findMany({
      where: { username: { in: candidates } },
      select: { username: true },
    });
    const takenSet = new Set(taken.map((user) => user.username));
    return candidates.filter((candidate) => !takenSet.has(candidate));
  }

  /** O nome com números no fim: 258 (o indicativo) e alguns ao acaso. */
  private numbered(root: string): string[] {
    const numbers = new Set<number>([258]);
    while (numbers.size < 6) {
      numbers.add(numbers.size < 4 ? randomInt(10, 100) : randomInt(100, 1000));
    }
    return [...numbers]
      .map((n) => withNumber(root, n))
      .filter(
        (candidate, i, all) =>
          all.indexOf(candidate) === i && usernameProblem(candidate) === null,
      );
  }
}
