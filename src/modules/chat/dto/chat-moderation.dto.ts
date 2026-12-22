import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ChatReportReason } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class ReportConversationDto {
  @ApiProperty({
    enum: ChatReportReason,
    description:
      'OUTSIDE_PAYMENT (pede para pagar fora da Zuno), SCAM, ABUSE ou OTHER.',
  })
  @IsEnum(ChatReportReason)
  reason!: ChatReportReason;

  @ApiPropertyOptional({ example: 'Pediu-me para pagar para outro número.' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class OpenConversationAsAdminDto {
  @ApiProperty({
    example: 'Analisar a disputa sobre a entrega da betoneira.',
    description: 'Porque precisa de ler esta conversa. Fica em auditoria.',
  })
  @Transform(trimmed)
  @IsString()
  @MinLength(10, { message: 'Explique o motivo em pelo menos 10 caracteres.' })
  @MaxLength(300)
  reason!: string;
}

export class ResolveConversationReportDto {
  @ApiProperty({ example: 'Avisámos o fornecedor. Sem perda de dinheiro.' })
  @Transform(trimmed)
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  resolution!: string;
}
