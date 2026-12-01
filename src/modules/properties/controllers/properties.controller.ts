import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { AvailabilityQueryDto } from '../dto/availability-query.dto';
import { CreatePropertyDto } from '../dto/create-property.dto';
import { FindMyPropertiesQueryDto } from '../dto/find-my-properties-query.dto';
import { FindPropertiesQueryDto } from '../dto/find-properties-query.dto';
import { RejectPropertyDto } from '../dto/reject-property.dto';
import { UpdatePropertyDto } from '../dto/update-property.dto';
import { PropertiesService } from '../services/properties.service';

@ApiTags('Properties')
@Controller('properties')
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  @ApiOperation({
    summary: 'Pesquisar imóveis',
    description:
      'Público: só imóveis ACTIVE. Para filtrar por preço é preciso `mode` (SHORT_STAY: por noite; LONG_TERM: por mês). Com `checkIn` e `checkOut`, devolve só imóveis de estadia curta livres nessas noites.',
  })
  @ApiResponse({ status: 200, description: 'Imóveis obtidos com sucesso.' })
  findAll(@Query() query: FindPropertiesQueryDto) {
    return this.properties.findAll(query);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Os meus imóveis',
    description:
      'Todos os estados menos removido, com a morada e o motivo de rejeição. O ADMIN vê todos. Paginado: page=1 e limit=50 por omissão.',
  })
  @ApiResponse({ status: 200, description: 'Imóveis obtidos com sucesso.' })
  findMine(
    @CurrentUser() user: { id: string },
    @Query() query: FindMyPropertiesQueryDto,
  ) {
    return this.properties.findMine(user.id, query);
  }

  @Get('admin/pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: '[ADMIN] Imóveis por rever',
    description:
      'Os novos e os que voltaram à revisão depois de editados, do mais antigo para o mais recente.',
  })
  @ApiResponse({ status: 200, description: 'Imóveis pendentes obtidos.' })
  findPending(
    @CurrentUser() user: { id: string },
    @Query() query: FindMyPropertiesQueryDto,
  ) {
    return this.properties.findPending(user.id, query);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Publicar imóvel',
    description:
      'Nasce em PENDING_REVIEW e só aparece na pesquisa depois de um admin o aprovar. Um CLIENT passa a PROVIDER. Recusado (403) enquanto a conta estiver suspensa por strikes.',
  })
  @ApiBody({ type: CreatePropertyDto })
  @ApiResponse({ status: 201, description: 'Imóvel criado.' })
  @ApiResponse({
    status: 400,
    description: 'Dados inválidos ou modo incompleto.',
  })
  @ApiResponse({ status: 403, description: 'Conta suspensa.' })
  create(@CurrentUser() user: { id: string }, @Body() dto: CreatePropertyDto) {
    return this.properties.create(user.id, dto);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Detalhe do imóvel',
    description:
      'Público para imóveis ACTIVE, sem `address` e com a localização arredondada. Com a sessão do dono, de um admin ou de um cliente com estadia confirmada, inclui `address`. O dono e o admin vêem também imóveis fora da pesquisa.',
  })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiResponse({ status: 200, description: 'Imóvel obtido.' })
  @ApiResponse({ status: 404, description: 'Imóvel não encontrado.' })
  findOne(@Param('id') id: string, @CurrentUser() viewer?: { id: string }) {
    return this.properties.findOne(id, viewer?.id);
  }

  @Get(':id/availability')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Noites ocupadas (calendário)',
    description:
      'As noites entre `from` e `to` ocupadas por estadias confirmadas, como YYYY-MM-DD. Um pedido ainda por confirmar não ocupa noites.',
  })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiResponse({ status: 200, description: 'Disponibilidade obtida.' })
  availability(
    @Param('id') id: string,
    @Query() query: AvailabilityQueryDto,
    @CurrentUser() viewer?: { id: string },
  ) {
    return this.properties.availability(id, query, viewer?.id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Editar imóvel',
    description:
      'Só conta o que muda de facto. Mudar o título, a descrição ou o tipo de um imóvel aprovado devolve-o à revisão; qualquer mudança num rejeitado pede nova revisão. Os termos editados não mudam estadias já pedidas.',
  })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiBody({ type: UpdatePropertyDto })
  @ApiResponse({ status: 200, description: 'Imóvel atualizado.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  update(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: UpdatePropertyDto,
  ) {
    return this.properties.update(user.id, id, dto);
  }

  @Patch(':id/toggle')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Pausar ou reactivar o imóvel',
    description:
      'ACTIVE ↔ PAUSED; um imóvel RENTED volta a ACTIVE quando a casa fica livre. Um dono suspenso por strikes não reactiva.',
  })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiResponse({ status: 200, description: 'Disponibilidade alterada.' })
  toggle(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.properties.toggle(user.id, id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Remover imóvel (soft delete)',
    description:
      'Recusa com 400 enquanto houver estadias pedidas, confirmadas, a decorrer ou em disputa.',
  })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiResponse({ status: 200, description: 'Imóvel removido.' })
  remove(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.properties.remove(user.id, id);
  }

  @Patch(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Aprovar imóvel' })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiResponse({ status: 200, description: 'Imóvel aprovado.' })
  approve(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.properties.approve(user.id, id);
  }

  @Patch(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Rejeitar imóvel' })
  @ApiParam({ name: 'id', description: 'ID do imóvel' })
  @ApiBody({ type: RejectPropertyDto })
  @ApiResponse({ status: 200, description: 'Imóvel rejeitado.' })
  reject(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: RejectPropertyDto,
  ) {
    return this.properties.reject(user.id, id, dto.reason);
  }
}
