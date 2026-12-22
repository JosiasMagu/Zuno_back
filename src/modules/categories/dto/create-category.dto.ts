import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CategoryKind } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

import { CATEGORY_KIND_MESSAGE, SINGLE_CATEGORY_KINDS } from './category-kinds';

export class CreateCategoryDto {
  @ApiProperty({
    example: 'Fotografia',
    description: 'Nome da categoria',
    minLength: 2,
    maxLength: 120,
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    example: 'Photography',
    description:
      'Nome da categoria em inglês, para a aplicação em inglês. Sem ele, mostra-se o nome em português.',
    minLength: 2,
    maxLength: 120,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameEn?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/icon.png',
    description: 'URL do ícone da categoria',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  iconUrl?: string;

  @ApiPropertyOptional({
    example: 'ba6aae31-80be-46a2-9d91-6dcd19074d66',
    description: 'ID da categoria pai',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({
    enum: [CategoryKind.EQUIPMENT, CategoryKind.SERVICE],
    description:
      'Para equipamentos ou para serviços, nunca as duas: cada lado tem as suas categorias. Default: EQUIPMENT.',
  })
  @IsOptional()
  @IsIn(SINGLE_CATEGORY_KINDS, { message: CATEGORY_KIND_MESSAGE })
  kind?: CategoryKind;
}
