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
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../auth/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { CreateEquipmentDto } from '../dto/create-equipment.dto';
import {
  EquipmentSortBy,
  FindEquipmentQueryDto,
} from '../dto/find-equipment-query.dto';
import { FindMyListingsQueryDto } from '../dto/find-my-listings-query.dto';
import { UpdateEquipmentDto } from '../dto/update-equipment.dto';
import { RejectEquipmentDto } from '../dto/reject-equipment.dto';
import { EquipmentService } from '../services/equipment.service';
import {
  ApiData,
  ApiMessage,
  ApiPage,
} from '../../../shared/openapi/api-envelope';
import {
  EquipmentDetails,
  EquipmentListItem,
  EquipmentOwnerDetails,
  EquipmentOwnerListingItem,
  ProviderAnalytics,
} from '../responses/equipment.response';

@ApiTags('Equipment')
@Controller('equipment')
export class EquipmentController {
  constructor(private readonly equipmentService: EquipmentService) {}

  // Criar equipamento — qualquer utilizador autenticado

  @UseGuards(JwtAuthGuard)
  @Post()
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Criar equipamento',
    description:
      'Cria um novo equipamento. Fica em PENDING_REVIEW até o ADMIN aprovar. ' +
      'CLIENT é promovido automaticamente a PROVIDER.',
  })
  @ApiBody({ type: CreateEquipmentDto })
  @ApiData(EquipmentOwnerListingItem, {
    status: 201,
    description: 'Equipamento criado com sucesso.',
  })
  @ApiResponse({ status: 400, description: 'Dados inválidos.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  create(@CurrentUser() user: { id: string }, @Body() dto: CreateEquipmentDto) {
    return this.equipmentService.create(user.id, dto);
  }

  // Listar equipamentos activos (público)

  @Get()
  @ApiOperation({
    summary: 'Listar equipamentos com filtros',
    description: 'Devolve apenas equipamentos com status ACTIVE. Público.',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'search', required: false, example: 'gerador' })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'categorySlug', required: false, example: 'geradores' })
  @ApiQuery({ name: 'location', required: false, example: 'Maputo' })
  @ApiQuery({ name: 'minPrice', required: false, example: 1000 })
  @ApiQuery({ name: 'maxPrice', required: false, example: 5000 })
  @ApiQuery({ name: 'deliveryAvailable', required: false, example: true })
  @ApiQuery({ name: 'operatorAvailable', required: false, example: false })
  @ApiQuery({ name: 'onlyAvailableNow', required: false, example: true })
  @ApiQuery({ name: 'condition', required: false, example: 'GOOD' })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    enum: EquipmentSortBy,
    example: EquipmentSortBy.NEWEST,
  })
  @ApiPage(EquipmentListItem, {
    description: 'Equipamentos obtidos com sucesso.',
    flatTotals: true,
  })
  findAll(@Query() query: FindEquipmentQueryDto) {
    return this.equipmentService.findAll(query);
  }

  // Listings do utilizador autenticado — qualquer autenticado

  @Get('me/analytics')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Dashboard analítico do provider',
    description:
      'Agregados sobre os equipamentos do utilizador: counts por status, bookings por status, receita acumulada (charged + payout), rating médio.',
  })
  @ApiData(ProviderAnalytics, { description: 'Analytics obtidos com sucesso.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  getMyAnalytics(@CurrentUser() user: { id: string }) {
    return this.equipmentService.getProviderAnalytics(user.id);
  }

  @Get('me/listings')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Listar os meus equipamentos',
    description:
      'PROVIDER vê os seus, ADMIN vê todos. Paginado: defaults page=1, limit=50 (máx 100).',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiPage(EquipmentOwnerListingItem, {
    description: 'Equipamentos obtidos com sucesso.',
  })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  findMyListings(
    @CurrentUser() user: { id: string },
    @Query() query: FindMyListingsQueryDto,
  ) {
    return this.equipmentService.findMyListings(user.id, query);
  }

  @Get('me/listings/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Obter um dos meus equipamentos',
    description:
      'O anúncio como o dono o vê, em qualquer estado menos removido, com o motivo quando foi rejeitado. É daqui que a app lê um anúncio em revisão ou rejeitado para o editar. O ADMIN vê qualquer um.',
  })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiData(EquipmentOwnerDetails, {
    description: 'Equipamento obtido com sucesso.',
  })
  @ApiResponse({ status: 403, description: 'O anúncio é de outra conta.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  findMine(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.equipmentService.findMine(user.id, id);
  }

  // Equipamentos pendentes de revisão (ADMIN)

  @Get('admin/pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: '[ADMIN] Listar equipamentos pendentes de aprovação',
    description:
      'Os anúncios novos e os que voltaram à revisão depois de editados, do mais antigo para o mais recente. Paginado: page=1 e limit=50 por omissão (máx 100).',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiPage(EquipmentOwnerListingItem, {
    description: 'Equipamentos pendentes obtidos com sucesso.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  findPending(
    @CurrentUser() user: { id: string },
    @Query() query: FindMyListingsQueryDto,
  ) {
    return this.equipmentService.findPending(user.id, query);
  }

  // Detalhe público (só ACTIVE, salvo para quem gere o anúncio)

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Obter equipamento por ID',
    description:
      'Público: só anúncios activos. Com a sessão do dono ou de um admin, um anúncio em revisão ou rejeitado responde como em `me/listings/:id`.',
  })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiData(EquipmentDetails, { description: 'Equipamento obtido com sucesso.' })
  @ApiResponse({ status: 401, description: 'Token inválido ou expirado.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  findOne(@Param('id') id: string, @CurrentUser() viewer?: { id: string }) {
    return this.equipmentService.findOne(id, viewer?.id);
  }

  // Aprovar equipamento (ADMIN)

  @Patch(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Aprovar equipamento' })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiData(EquipmentOwnerListingItem, {
    description: 'Equipamento aprovado com sucesso.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  approve(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.equipmentService.approve(user.id, id);
  }

  // Rejeitar equipamento (ADMIN)

  @Patch(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: '[ADMIN] Rejeitar equipamento' })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiBody({ type: RejectEquipmentDto })
  @ApiData(EquipmentOwnerListingItem, { description: 'Equipamento rejeitado.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  reject(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: RejectEquipmentDto,
  ) {
    return this.equipmentService.reject(user.id, id, dto.reason);
  }

  // Alternar disponibilidade — qualquer autenticado, service valida ownership

  @Patch(':id/toggle-availability')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Alternar disponibilidade do equipamento' })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiData(EquipmentOwnerListingItem, {
    description: 'Disponibilidade alterada com sucesso.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  toggleAvailability(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return this.equipmentService.toggleAvailability(user.id, id);
  }

  // Actualizar equipamento — qualquer autenticado, service valida ownership

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Actualizar equipamento',
    description:
      'Só conta o que muda de facto. Mudar o título, a descrição ou a categoria de um anúncio aprovado devolve-o à revisão, salvo se o dono for um provider verificado. Qualquer mudança num anúncio rejeitado pede nova revisão. Preço, depósito, quantidade e localização não passam por revisão.',
  })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiBody({ type: UpdateEquipmentDto })
  @ApiData(EquipmentOwnerListingItem, {
    description: 'Equipamento atualizado com sucesso.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  update(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: UpdateEquipmentDto,
  ) {
    return this.equipmentService.update(user.id, id, dto);
  }

  // Soft delete — qualquer autenticado, service valida ownership

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Remover equipamento (soft delete)',
    description:
      'Recusa com 400 enquanto o equipamento tiver reservas em curso (pendentes, confirmadas, activas ou em disputa).',
  })
  @ApiParam({ name: 'id', description: 'ID do equipamento' })
  @ApiMessage({ description: 'Equipamento removido com sucesso.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  remove(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.equipmentService.remove(user.id, id);
  }
}
