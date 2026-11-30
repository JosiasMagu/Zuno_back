import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Idempotent } from '../../../common/idempotency/idempotent.decorator';
import { CreateBookingDto } from '../dto/create-booking.dto';
import { FindBookingsQueryDto } from '../dto/find-bookings-query.dto';
import { UpdateBookingStatusDto } from '../dto/update-booking-status.dto';
import { BookingsService } from '../services/bookings.service';
import { ApiData, ApiPage } from '../../../shared/openapi/api-envelope';
import { BookingDetails, BookingListItem } from '../responses/booking.response';

@ApiTags('Bookings')
@Controller('bookings')
@UseGuards(JwtAuthGuard)
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(UserRole.CLIENT, UserRole.PROVIDER, UserRole.ADMIN)
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  @Idempotent()
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Criar reserva',
    description:
      'Requer cabeçalho **Idempotency-Key** (UUID v4) para evitar duplicação de reservas em retries de rede. Retries com a mesma key devolvem a reserva original em vez de criarem outra.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'UUID único por tentativa de criação (TTL 24h).',
  })
  @ApiBody({ type: CreateBookingDto })
  @ApiData(BookingListItem, {
    status: 201,
    description: 'Reserva criada com sucesso.',
  })
  @ApiResponse({
    status: 400,
    description: 'Dados inválidos ou Idempotency-Key ausente.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Equipamento não encontrado.' })
  @ApiResponse({
    status: 409,
    description:
      'Idempotency-Key reutilizada com body diferente, ou pedido ainda em curso.',
  })
  create(@CurrentUser() user: { id: string }, @Body() dto: CreateBookingDto) {
    return this.bookingsService.create(user.id, dto);
  }

  @Get('me')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CLIENT, UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Listar reservas do utilizador autenticado como cliente',
  })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'status', required: false, example: 'PENDING' })
  @ApiPage(BookingListItem, { description: 'Reservas obtidas com sucesso.' })
  findMyBookings(
    @CurrentUser() user: { id: string },
    @Query() query: FindBookingsQueryDto,
  ) {
    return this.bookingsService.findMyBookings(user.id, query);
  }

  // Qualquer conta pode perguntar: a app pede isto a todas, para o contador do
  // separador de pedidos. Quem não tem anúncios recebe uma lista vazia.
  @Get('owner')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CLIENT, UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Listar reservas como proprietário' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 10 })
  @ApiQuery({ name: 'status', required: false, example: 'CONFIRMED' })
  @ApiPage(BookingListItem, {
    description: 'Reservas do proprietário obtidas com sucesso.',
  })
  findOwnerBookings(
    @CurrentUser() user: { id: string },
    @Query() query: FindBookingsQueryDto,
  ) {
    return this.bookingsService.findOwnerBookings(user.id, query);
  }

  @Get(':id')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CLIENT, UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Obter reserva por ID' })
  @ApiParam({ name: 'id', description: 'ID da reserva' })
  @ApiData(BookingDetails, { description: 'Reserva obtida com sucesso.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Reserva não encontrada.' })
  findOne(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.bookingsService.findOne(user.id, id);
  }

  @Patch(':id/confirm')
  @UseGuards(RolesGuard)
  @Roles(UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Confirmar reserva' })
  @ApiParam({ name: 'id', description: 'ID da reserva' })
  @ApiData(BookingListItem, { description: 'Reserva confirmada com sucesso.' })
  @ApiResponse({ status: 400, description: 'Operação inválida.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Reserva não encontrada.' })
  confirm(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.bookingsService.confirm(user.id, id);
  }

  @Patch(':id/confirm-return')
  @UseGuards(RolesGuard)
  @Roles(UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Confirmar devolução do equipamento (checkpoint 2 do escrow)',
    description:
      'O provider confirma que o equipamento foi devolvido em boas condições: a reserva conclui e o depósito é devolvido ao cliente. Para reclamar o depósito por dano, usar POST /disputes/deposit-claim dentro da janela de reclamação.',
  })
  @ApiParam({ name: 'id', description: 'ID da reserva' })
  @ApiData(BookingListItem, {
    description: 'Devolução confirmada e reserva concluída.',
  })
  @ApiResponse({ status: 400, description: 'Operação inválida.' })
  confirmReturn(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.bookingsService.complete(user.id, id);
  }

  @Patch(':id/complete')
  @UseGuards(RolesGuard)
  @Roles(UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Marcar reserva como concluída (alias de confirm-return)',
    deprecated: true,
  })
  @ApiParam({ name: 'id', description: 'ID da reserva' })
  @ApiData(BookingListItem, { description: 'Reserva concluída com sucesso.' })
  complete(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.bookingsService.complete(user.id, id);
  }

  @Patch(':id/cancel')
  @UseGuards(RolesGuard)
  @Roles(UserRole.CLIENT, UserRole.PROVIDER, UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Cancelar reserva' })
  @ApiParam({ name: 'id', description: 'ID da reserva' })
  @ApiBody({ type: UpdateBookingStatusDto })
  @ApiData(BookingListItem, { description: 'Reserva cancelada com sucesso.' })
  @ApiResponse({ status: 400, description: 'Operação inválida.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Reserva não encontrada.' })
  cancel(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: UpdateBookingStatusDto,
  ) {
    return this.bookingsService.cancel(user.id, id, dto);
  }
}
