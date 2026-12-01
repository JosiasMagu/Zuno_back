import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional } from 'class-validator';

export class AvailabilityQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Primeiro dia do calendário. Por omissão, hoje.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    example: '2027-03-01',
    description:
      'Dia em que o calendário acaba; esse dia já não conta. Por omissão, 90 dias depois de `from`. Máximo 366 dias.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
