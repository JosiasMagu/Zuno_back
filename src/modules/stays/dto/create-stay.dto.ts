import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { MAX_PROPERTY_GUESTS } from '../../../shared/constants/policy';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateStayDto {
  @ApiProperty({ description: 'ID do imóvel' })
  @Transform(trimmed)
  @IsUUID()
  propertyId!: string;

  @ApiProperty({
    example: '2026-12-20',
    description: 'Dia de entrada. A hora vem do imóvel (checkInTime).',
  })
  @IsDateString()
  checkIn!: string;

  @ApiProperty({
    example: '2026-12-23',
    description: 'Dia de saída. A hora vem do imóvel (checkOutTime).',
  })
  @IsDateString()
  checkOut!: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PROPERTY_GUESTS)
  guests!: number;

  @ApiPropertyOptional({
    example: 'Chegamos por volta das 18h, vindos de Xai-Xai.',
    maxLength: 1000,
  })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  note?: string;
}
