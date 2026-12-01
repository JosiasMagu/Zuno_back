import { PartialType } from '@nestjs/swagger';

import { CreatePropertyDto } from './create-property.dto';

/**
 * Edição de um imóvel: os mesmos campos e regras da criação, todos opcionais.
 * Só conta o que muda de facto, e o modo que fica tem de continuar completo.
 */
export class UpdatePropertyDto extends PartialType(CreatePropertyDto) {}
