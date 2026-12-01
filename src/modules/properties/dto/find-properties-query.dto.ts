import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PropertyAmenity,
  PropertyRentalMode,
  PropertyType,
} from '@prisma/client';

import {
  MAX_SEARCH_LENGTH,
  PaginationQueryDto,
} from '../../../common/dto/pagination-query.dto';
import { toOptionalBoolean } from '../../../common/dto/transforms';
import {
  MAX_PROPERTY_GUESTS,
  MAX_PROPERTY_ROOMS,
} from '../../../shared/constants/policy';

function toOptionalTrimmedString(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

/** Aceita `amenities=WIFI,POOL` e `amenities=WIFI&amenities=POOL`. */
function toStringList(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  const items = Array.isArray(value) ? value : [value];

  return items
    .flatMap((item) => (typeof item === 'string' ? item.split(',') : [item]))
    .map((item) => (typeof item === 'string' ? item.trim() : item))
    .filter((item) => item !== '');
}

export class FindPropertiesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: PropertyRentalMode,
    description:
      'SHORT_STAY devolve os imóveis com estadia curta (incluindo BOTH); LONG_TERM os de arrendamento (incluindo BOTH); BOTH só os que têm os dois. Obrigatório para filtrar por preço.',
  })
  @IsOptional()
  @IsEnum(PropertyRentalMode)
  mode?: PropertyRentalMode;

  @ApiPropertyOptional({ enum: PropertyType })
  @IsOptional()
  @IsEnum(PropertyType)
  type?: PropertyType;

  @ApiPropertyOptional({ example: 'Maputo' })
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ example: 'Sommerschield' })
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  @MaxLength(100)
  neighbourhood?: string;

  @ApiPropertyOptional({
    example: 'varanda',
    description: 'Procura no título, na descrição, na cidade e no bairro.',
  })
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  @MaxLength(MAX_SEARCH_LENGTH)
  search?: string;

  @ApiPropertyOptional({ example: 2, description: 'Mínimo de quartos.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_PROPERTY_ROOMS)
  bedrooms?: number;

  @ApiPropertyOptional({
    example: 1000,
    description: 'Por noite com mode=SHORT_STAY, por mês com mode=LONG_TERM.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({
    example: 5000,
    description: 'Por noite com mode=SHORT_STAY, por mês com mode=LONG_TERM.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean()
  furnished?: boolean;

  @ApiPropertyOptional({
    enum: PropertyAmenity,
    isArray: true,
    example: 'WATER_TANK,WIFI',
    description: 'O imóvel tem todas estas comodidades.',
  })
  @IsOptional()
  @Transform(({ value }) => toStringList(value))
  @IsArray()
  @ArrayUnique()
  @IsEnum(PropertyAmenity, { each: true })
  amenities?: PropertyAmenity[];

  @ApiPropertyOptional({
    example: '2026-12-20',
    description:
      'Com `checkOut` (e `guests`, opcional): só imóveis de estadia curta livres nessas noites.',
  })
  @IsOptional()
  @IsDateString()
  checkIn?: string;

  @ApiPropertyOptional({ example: '2026-12-23' })
  @IsOptional()
  @IsDateString()
  checkOut?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PROPERTY_GUESTS)
  guests?: number;

  @ApiPropertyOptional({ description: 'Só os imóveis deste dono.' })
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsUUID()
  ownerId?: string;
}
