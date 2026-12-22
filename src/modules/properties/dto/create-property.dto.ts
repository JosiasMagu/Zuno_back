import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  PropertyAmenity,
  PropertyRentalMode,
  PropertyType,
} from '@prisma/client';

import { toOptionalBoolean } from '../../../common/dto/transforms';
import {
  MAX_ADVANCE_MONTHS,
  MAX_DEPOSIT_AMOUNT,
  MAX_DEPOSIT_MONTHS,
  MAX_LISTING_PRICE,
  MAX_MIN_LEASE_MONTHS,
  MAX_PROPERTY_AREA_M2,
  MAX_PROPERTY_GUESTS,
  MAX_PROPERTY_ROOMS,
  MIN_ADVANCE_MONTHS,
  STAY_MAX_NIGHTS,
} from '../../../shared/constants/policy';
import { TIME_OF_DAY } from '../../stays/stay-rules';

export const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const TIME_MESSAGE = 'A hora tem de estar no formato HH:mm (ex.: 14:00).';

/**
 * Um imóvel novo. O modo decide o que é obrigatório: estadia curta exige
 * `pricePerNight` e `maxGuests`; arrendamento exige `monthlyRent` e
 * `advanceMonths`; os dois modos exigem tudo. Essa regra valida-se no serviço.
 */
export class CreatePropertyDto {
  @ApiProperty({ example: 'Apartamento T2 na Sommerschield', minLength: 3 })
  @Transform(trimmed)
  @IsString()
  @MinLength(3)
  @MaxLength(150)
  title!: string;

  @ApiProperty({
    example:
      'Apartamento mobilado com varanda, a 5 minutos da Julius Nyerere. Água e luz estáveis.',
    minLength: 20,
  })
  @Transform(trimmed)
  @IsString()
  @MinLength(20)
  @MaxLength(3000)
  description!: string;

  @ApiProperty({ enum: PropertyType, example: PropertyType.APARTMENT })
  @IsEnum(PropertyType)
  type!: PropertyType;

  @ApiProperty({
    enum: PropertyRentalMode,
    example: PropertyRentalMode.SHORT_STAY,
  })
  @IsEnum(PropertyRentalMode)
  rentalMode!: PropertyRentalMode;

  @ApiProperty({ example: 2, description: '0 = estúdio ou quarto único.' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_PROPERTY_ROOMS)
  bedrooms!: number;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_PROPERTY_ROOMS)
  bathrooms!: number;

  @ApiPropertyOptional({ example: 85 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PROPERTY_AREA_M2)
  areaM2?: number;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toOptionalBoolean(value))
  @IsBoolean()
  furnished?: boolean;

  @ApiPropertyOptional({
    example: 4,
    description: 'Obrigatório quando o modo inclui estadia curta.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PROPERTY_GUESTS)
  maxGuests?: number;

  @ApiPropertyOptional({
    enum: PropertyAmenity,
    isArray: true,
    example: [PropertyAmenity.WATER_TANK, PropertyAmenity.WIFI],
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(PropertyAmenity, { each: true })
  amenities?: PropertyAmenity[];

  @ApiProperty({ example: 'Maputo' })
  @Transform(trimmed)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city!: string;

  @ApiProperty({ example: 'Sommerschield' })
  @Transform(trimmed)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  neighbourhood!: string;

  @ApiProperty({
    example: 'Rua da Resistência, 123, 2.º andar',
    description:
      'Privada: só aparece ao cliente com estadia confirmada, visita confirmada ou arrendamento aprovado.',
  })
  @Transform(trimmed)
  @IsString()
  @MinLength(5)
  @MaxLength(300)
  address!: string;

  @ApiPropertyOptional({ example: -25.9653 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 32.5892 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({
    example: 3500,
    description:
      'Preço por noite. Obrigatório quando o modo inclui estadia curta.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(MAX_LISTING_PRICE)
  pricePerNight?: number;

  @ApiPropertyOptional({
    example: 500,
    description: 'Taxa de limpeza por estadia.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(MAX_LISTING_PRICE)
  cleaningFee?: number;

  @ApiPropertyOptional({
    example: 2000,
    default: 0,
    description: 'Caução da estadia. Pode ser 0.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(MAX_DEPOSIT_AMOUNT)
  stayDeposit?: number;

  @ApiPropertyOptional({ example: 2, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(STAY_MAX_NIGHTS)
  minNights?: number;

  @ApiPropertyOptional({ example: '14:00', default: '14:00' })
  @IsOptional()
  @Matches(TIME_OF_DAY, { message: TIME_MESSAGE })
  checkInTime?: string;

  @ApiPropertyOptional({ example: '11:00', default: '11:00' })
  @IsOptional()
  @Matches(TIME_OF_DAY, { message: TIME_MESSAGE })
  checkOutTime?: string;

  @ApiPropertyOptional({
    example: 25000,
    description: 'Renda mensal. Obrigatória quando o modo inclui arrendamento.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(MAX_LISTING_PRICE)
  monthlyRent?: number;

  @ApiPropertyOptional({
    example: 1,
    default: 1,
    description: 'Caução em meses de renda.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_DEPOSIT_MONTHS)
  depositMonths?: number;

  @ApiPropertyOptional({
    example: 3,
    description:
      'Meses de renda adiantada na entrada. Sem valor por defeito: obrigatório quando o modo inclui arrendamento.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_ADVANCE_MONTHS)
  @Max(MAX_ADVANCE_MONTHS)
  advanceMonths?: number;

  @ApiPropertyOptional({ example: 6, default: 6 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_MIN_LEASE_MONTHS)
  minLeaseMonths?: number;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toOptionalBoolean(value))
  @IsBoolean()
  utilitiesIncluded?: boolean;

  @ApiPropertyOptional({
    example: '2027-01-01',
    description: 'Arrendamento: a partir de quando o inquilino pode entrar.',
  })
  @IsOptional()
  @IsDateString()
  availableFrom?: string;
}
