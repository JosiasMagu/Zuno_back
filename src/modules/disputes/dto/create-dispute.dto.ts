import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { DisputeReason } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

import { IsEvidenceUrls } from './evidence-urls';

export class CreateDisputeDto {
  @ApiPropertyOptional({
    description:
      'ID da reserva de equipamento. Obrigatório se não fornecer serviceBookingId.',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsUUID()
  bookingId?: string;

  @ApiPropertyOptional({
    description:
      'ID da reserva de serviço. Obrigatório se não fornecer bookingId.',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsUUID()
  serviceBookingId?: string;

  @ApiPropertyOptional({
    description:
      'ID da estadia num imóvel. Indica exactamente um de bookingId, serviceBookingId ou stayId.',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsUUID()
  stayId?: string;

  @ApiProperty({ description: 'ID do pagamento associado' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsUUID()
  paymentId?: string;

  @ApiProperty({ enum: DisputeReason, example: DisputeReason.DAMAGED })
  @IsEnum(DisputeReason)
  reason?: DisputeReason;

  @ApiProperty({ minLength: 5, maxLength: 2000 })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({
    description:
      'URLs das fotos de evidência (já carregadas via POST /disputes/upload-evidence)',
    type: [String],
  })
  @IsEvidenceUrls()
  evidenceUrls?: string[];
}
