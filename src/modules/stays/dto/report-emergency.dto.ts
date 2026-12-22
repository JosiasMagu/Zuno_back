import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StayEmergencyKind } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReportEmergencyDto {
  @ApiProperty({
    enum: StayEmergencyKind,
    description:
      'O que se passa: ACCESS (não consegue entrar), WATER, POWER, SECURITY, DAMAGE, HEALTH ou OTHER.',
  })
  @IsEnum(StayEmergencyKind)
  kind!: StayEmergencyKind;

  @ApiPropertyOptional({
    example: 'A torneira da cozinha rebentou e está a inundar.',
    description: 'Mais detalhes para o dono.',
    maxLength: 500,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  note?: string;
}
