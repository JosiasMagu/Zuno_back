import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';

import { MAX_PROPERTY_GUESTS } from '../../../shared/constants/policy';

export class StayQuoteQueryDto {
  @ApiProperty({ description: 'ID do imóvel' })
  @IsUUID()
  propertyId!: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  checkIn!: string;

  @ApiProperty({ example: '2026-12-23' })
  @IsDateString()
  checkOut!: string;

  @ApiPropertyOptional({ example: 2, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PROPERTY_GUESTS)
  guests?: number;
}
