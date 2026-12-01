import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

import { toE164WhenPossible, toNormalizedUsername } from './account-fields';

/** Entra-se com o telemóvel ou com o nome de utilizador: um dos dois. */
export class LoginDto {
  // Não se exige aqui um telemóvel válido: uma conta antiga cujo telefone não
  // se consiga normalizar continua a poder entrar com o que tem gravado.
  @ApiPropertyOptional({
    example: '841234567',
    description:
      'Telemóvel da conta, com ou sem o indicativo +258. Obrigatório se não vier `username`.',
  })
  @ValidateIf((dto: LoginDto) => dto.username === undefined)
  @Transform(({ value }) => toE164WhenPossible(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  phone?: string;

  // O formato não se valida aqui: um nome mal escrito dá a mesma resposta
  // que uma password errada.
  @ApiPropertyOptional({
    example: 'joao.macamo',
    description:
      'Nome de utilizador da conta (com ou sem "@"). Obrigatório se não vier `phone`.',
  })
  @ValidateIf((dto: LoginDto) => dto.phone === undefined)
  @Transform(({ value }: { value: unknown }) => toNormalizedUsername(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  username?: string;

  @ApiProperty({ description: 'Palavra-passe da conta' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
