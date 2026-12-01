import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UsernameAvailabilityQueryDto {
  // Aceita-se qualquer texto: um formato errado responde com o motivo e com
  // sugestões, em vez de um 400.
  @ApiProperty({ example: 'joao', description: 'O nome que a pessoa escreveu' })
  @IsString()
  @MaxLength(60)
  username!: string;

  @ApiPropertyOptional({
    example: 'João Macamo',
    description: 'Nome da pessoa, para as sugestões',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
}
