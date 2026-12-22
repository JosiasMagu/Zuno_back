import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsString,
  Matches,
  MinLength,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

import {
  E164_MZ_MOBILE,
  normalizeMzPhone,
} from '../../../shared/phone/mz-phone';
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from '../auth.policy';
import { COMMON_PASSWORDS } from '../common-passwords';
import {
  normalizeUsername,
  usernameProblem,
  usernameProblemMessage,
} from '../username';

/**
 * Passa um telemóvel moçambicano para E.164. O que não for um telemóvel
 * moçambicano segue como veio, só sem espaços nas pontas.
 */
export function toE164WhenPossible(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return normalizeMzPhone(value) ?? value.trim();
}

/**
 * Telefone de uma conta. Aceita os formatos habituais de um telemóvel
 * moçambicano e entrega ao serviço sempre o mesmo, `+258841234567`, para
 * que cada número corresponda a uma só conta.
 */
export function IsMzPhone() {
  return applyDecorators(
    Transform(({ value }) => toE164WhenPossible(value)),
    Matches(E164_MZ_MOBILE, {
      message:
        'Indique um número de telemóvel moçambicano válido, por exemplo 841234567.',
    }),
  );
}

@ValidatorConstraint({ name: 'fitsInBcrypt' })
class FitsInBcrypt implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return (
      typeof value === 'string' &&
      Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES
    );
  }

  defaultMessage(): string {
    return 'A palavra-passe é demasiado longa.';
  }
}

@ValidatorConstraint({ name: 'notCommonPassword' })
class NotCommonPassword implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return (
      typeof value === 'string' && !COMMON_PASSWORDS.has(value.toLowerCase())
    );
  }

  defaultMessage(): string {
    return 'Essa palavra-passe é demasiado comum. Escolha outra.';
  }
}

/**
 * Uma password a definir (registo, reset ou troca). Conta o tamanho, e não a
 * mistura de maiúsculas, dígitos e símbolos: recusa-se a que for curta, a
 * que o bcrypt cortaria e as mais usadas no mundo.
 */
export function IsNewPassword() {
  return applyDecorators(
    IsString(),
    MinLength(PASSWORD_MIN_LENGTH, {
      message: `A palavra-passe tem de ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    }),
    Validate(FitsInBcrypt),
    Validate(NotCommonPassword),
  );
}

@ValidatorConstraint({ name: 'username' })
class ValidUsername implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && usernameProblem(value) === null;
  }

  defaultMessage(args?: ValidationArguments): string {
    const value: unknown = args?.value;
    const problem =
      typeof value === 'string' ? usernameProblem(value) : 'INVALID';
    return usernameProblemMessage(problem ?? 'INVALID');
  }
}

@ValidatorConstraint({ name: 'usernameFormat' })
class UsernameFormat implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && usernameProblem(value) !== 'INVALID';
  }

  defaultMessage(): string {
    return usernameProblemMessage('INVALID');
  }
}

/** Normaliza um nome de utilizador; o que não for texto segue como veio, para o validador recusar. */
export function toNormalizedUsername(value: unknown): unknown {
  return typeof value === 'string' ? normalizeUsername(value) : value;
}

/**
 * Nome de utilizador a escolher no registo. Chega ao serviço já
 * normalizado: sem espaços nas pontas, sem "@" e em minúsculas.
 */
export function IsUsername() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) => toNormalizedUsername(value)),
    IsString(),
    Validate(ValidUsername),
  );
}

/**
 * Nome de utilizador num perfil: aqui só se valida o formato. Se o nome é
 * reservado vê-o o serviço, e só quando muda: uma conta antiga pode ter um
 * (o backfill só reservou a lista exacta) e reenviá-lo sem mudar não é erro.
 */
export function IsUsernameFormat() {
  return applyDecorators(
    Transform(({ value }: { value: unknown }) => toNormalizedUsername(value)),
    IsString(),
    Validate(UsernameFormat),
  );
}
