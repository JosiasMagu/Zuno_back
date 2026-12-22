import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DisputeReason } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

import { IsEvidenceUrls } from './evidence-urls';

/** Indica exactamente um de `bookingId` (equipamento) ou `stayId` (estadia). */
export class ClaimDepositDto {
  @ApiPropertyOptional({
    description:
      'ID da reserva de equipamento (ACTIVE). Obrigatório se não fornecer stayId.',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  bookingId?: string;

  @ApiPropertyOptional({
    description:
      'ID da estadia (ACTIVE), para reclamar a caução por dano na casa. Obrigatório se não fornecer bookingId.',
  })
  @IsOptional()
  @IsUUID()
  stayId?: string;

  @ApiPropertyOptional({
    enum: DisputeReason,
    default: DisputeReason.DAMAGED,
    description: 'Motivo da reclamação do depósito.',
  })
  @IsOptional()
  @IsEnum(DisputeReason)
  reason?: DisputeReason;

  @ApiProperty({
    description: 'Descrição do dano/problema encontrado na devolução.',
    example: 'A betoneira foi devolvida com o motor queimado.',
  })
  @IsString()
  @MinLength(20, {
    message: 'A descrição tem de ter pelo menos 20 caracteres.',
  })
  @MaxLength(2000)
  description!: string;

  @ApiPropertyOptional({
    description: 'URLs de fotos que evidenciam o dano.',
    type: [String],
  })
  @IsEvidenceUrls()
  evidenceUrls?: string[];
}
