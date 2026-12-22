import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty({ description: 'Password actual da conta.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;
}
