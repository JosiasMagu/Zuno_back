import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaymentMethod } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class InitiateStayPaymentDto {
  @ApiProperty({ description: 'ID da estadia confirmada a pagar.' })
  @IsUUID()
  stayId!: string;

  @ApiPropertyOptional({
    enum: PaymentMethod,
    default: PaymentMethod.MPESA,
    description: 'Método de pagamento. Por omissão, M-Pesa.',
  })
  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;
}
