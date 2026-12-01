import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { trimmed } from './create-property.dto';

export class RejectPropertyDto {
  @ApiPropertyOptional({
    example: 'As fotos não mostram o interior da casa.',
    description: 'Motivo da rejeição, para o dono saber o que corrigir.',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(500)
  reason?: string;
}
