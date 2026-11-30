import { ApiProperty } from '@nestjs/swagger';

/**
 * Um campo cujo valor é um dos de um enum. O enum fica no contrato com o seu
 * nome, uma vez, em vez de repetido em cada campo que o usa.
 */
export function ApiEnum(
  values: Record<string, string>,
  name: string,
  options: { nullable?: boolean; isArray?: boolean } = {},
) {
  return ApiProperty({ enum: values, enumName: name, ...options });
}
