import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { VisitStatus } from '@prisma/client';

import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Pedir uma visita a uma casa para arrendar. */
export class CreateVisitDto {
  @ApiProperty({ description: 'A casa a visitar.' })
  @IsUUID()
  propertyId!: string;

  @ApiProperty({
    example: '2026-12-28T10:00:00+02:00',
    description:
      'Dia e hora propostos. Pelo menos 3 horas depois de agora, até 30 dias, a começar entre as 7h e as 19h de Moçambique.',
  })
  @IsISO8601({ strict: true })
  scheduledFor!: string;

  @ApiPropertyOptional({
    example: 'Posso ir com a minha esposa?',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  message?: string;
}

/** Motivo opcional de uma recusa ou de um cancelamento. */
export class VisitReasonDto {
  @ApiPropertyOptional({
    example: 'Já não estou disponível nesse dia.',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason?: string;
}

/** O cliente diz que o dono não apareceu. */
export class ReportVisitNoShowDto {
  @ApiPropertyOptional({
    example: 'Esperei 30 minutos e ninguém abriu.',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** O admin decide uma falta reportada. */
export class ResolveVisitNoShowDto {
  @ApiProperty({
    description:
      'true: o dono faltou (a taxa volta ao cliente e o dono leva uma falta). false: a visita aconteceu (a taxa fica para a Zuno).',
  })
  @IsBoolean()
  ownerMissed!: boolean;
}

export class FindVisitsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: VisitStatus, description: 'Filtrar por estado' })
  @IsOptional()
  @IsEnum(VisitStatus)
  status?: VisitStatus;
}
