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
import {
  ApiBearerAuth,
  ApiBody,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';

import { Idempotent } from '../../../common/idempotency/idempotent.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { CreateStayDto } from '../dto/create-stay.dto';
import { FindStaysQueryDto } from '../dto/find-stays-query.dto';
import { StayQuoteQueryDto } from '../dto/stay-quote-query.dto';
import { StayReasonDto } from '../dto/stay-reason.dto';
import { ReportEmergencyDto } from '../dto/report-emergency.dto';
import { StayEmergenciesService } from '../services/stay-emergencies.service';
import { StaysService } from '../services/stays.service';

@ApiTags('Stays')
@Controller('stays')
export class StaysController {
  constructor(
    private readonly stays: StaysService,
    private readonly emergencies: StayEmergenciesService,
  ) {}

  @Get('quote')
  @ApiOperation({
    summary: 'Orçamento de uma estadia (público)',
    description:
      'O preço sem criar nada: noites × preço, limpeza e caução, e se as noites estão livres.',
  })
  @ApiResponse({ status: 200, description: 'Orçamento calculado.' })
  @ApiResponse({
    status: 400,
    description: 'Datas, noites ou hóspedes inválidos.',
  })
  quote(@Query() query: StayQuoteQueryDto) {
    return this.stays.quote(query);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Throttle({ global: { ttl: 60_000, limit: 20 } })
  @Idempotent()
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Pedir uma estadia',
    description:
      'Fica PENDING até o dono confirmar (24 horas). Um pedido não ocupa as noites: só a confirmação as ocupa. Exige o cabeçalho **Idempotency-Key**, como POST /bookings.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: 'UUID único por tentativa de criação (TTL 24h).',
  })
  @ApiBody({ type: CreateStayDto })
  @ApiResponse({ status: 201, description: 'Pedido enviado ao dono.' })
  @ApiResponse({
    status: 400,
    description: 'Dados inválidos ou noites ocupadas.',
  })
  create(@CurrentUser() user: { id: string }, @Body() dto: CreateStayDto) {
    return this.stays.create(user.id, dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'As minhas estadias (como cliente)' })
  @ApiResponse({ status: 200, description: 'Estadias obtidas.' })
  findMine(
    @CurrentUser() user: { id: string },
    @Query() query: FindStaysQueryDto,
  ) {
    return this.stays.findMine(user.id, query);
  }

  // Qualquer conta pode perguntar: quem não tem imóveis recebe uma lista vazia.
  @Get('hosting')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Estadias nos meus imóveis (como dono)' })
  @ApiResponse({ status: 200, description: 'Estadias obtidas.' })
  findHosting(
    @CurrentUser() user: { id: string },
    @Query() query: FindStaysQueryDto,
  ) {
    return this.stays.findHosting(user.id, query);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Detalhe da estadia',
    description:
      'Para o cliente, o dono e o admin. A morada do imóvel aparece ao cliente a partir da confirmação.',
  })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiResponse({ status: 200, description: 'Estadia obtida.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  findOne(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.stays.findOne(user.id, id);
  }

  @Patch(':id/confirm')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Confirmar o pedido (dono)',
    description:
      'As noites passam a estar ocupadas e o cliente tem 24 horas (ou até à entrada) para pagar. Os outros pedidos pendentes para as mesmas noites ficam recusados.',
  })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiResponse({ status: 200, description: 'Estadia confirmada.' })
  confirm(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.stays.confirm(user.id, id);
  }

  @Patch(':id/decline')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Recusar o pedido (dono)' })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiBody({ type: StayReasonDto, required: false })
  @ApiResponse({ status: 200, description: 'Pedido recusado.' })
  decline(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: StayReasonDto,
  ) {
    return this.stays.decline(user.id, id, dto);
  }

  @Patch(':id/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Cancelar a estadia (cliente, dono ou admin)',
    description:
      'Cliente até 48h antes da entrada: reembolso total. A menos de 48h: ficam 30% das noites para o dono (menos a taxa); o resto, a caução e a taxa voltam. Dono que cancela uma estadia confirmada: reembolso total e strike. Depois da hora de entrada, com o pagamento retido, o cliente já não cancela (STAY_CHECK_IN_PASSED).',
  })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiBody({ type: StayReasonDto, required: false })
  @ApiResponse({ status: 200, description: 'Estadia cancelada.' })
  cancel(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: StayReasonDto,
  ) {
    return this.stays.cancel(user.id, id, dto);
  }

  @Post(':id/emergency')
  @UseGuards(JwtAuthGuard)
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Enviar uma emergência (hóspede)',
    description:
      'Durante a estadia: chega ao dono como mensagem urgente no chat e notificação, e aos admins. Devolve o telefone do dono para ligar.',
  })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiResponse({ status: 201, description: 'Emergência enviada.' })
  reportEmergency(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
    @Body() dto: ReportEmergencyDto,
  ) {
    return this.emergencies.report(user.id, id, dto);
  }

  @Get('admin/emergencies')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Emergências por resolver (admin)' })
  openEmergencies() {
    return this.emergencies.findOpen();
  }

  @Patch('emergencies/:emergencyId/resolve')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Dar uma emergência por resolvida (dono ou admin)' })
  @ApiParam({ name: 'emergencyId', description: 'ID da emergência' })
  resolveEmergency(
    @CurrentUser() user: { id: string },
    @Param('emergencyId') emergencyId: string,
  ) {
    return this.emergencies.resolve(user.id, emergencyId);
  }

  @Patch(':id/leave-early')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Sair mais cedo (hóspede)',
    description:
      'O hóspede termina a estadia antes do fim. A saída passa a ser agora e as noites que sobravam voltam a estar livres; as noites pagas não se devolvem. A estadia conclui quando o dono confirmar que a casa ficou em ordem (e a caução volta).',
  })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiResponse({ status: 200, description: 'Saída antecipada registada.' })
  leaveEarly(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.stays.leaveEarly(user.id, id);
  }

  @Patch(':id/confirm-checkout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Confirmar a saída (dono)',
    description:
      'A casa ficou em ordem: a estadia conclui e a caução volta ao cliente. Para reclamar a caução por dano, usar POST /disputes/deposit-claim com stayId, dentro de 48 horas depois da saída.',
  })
  @ApiParam({ name: 'id', description: 'ID da estadia' })
  @ApiResponse({ status: 200, description: 'Estadia concluída.' })
  confirmCheckout(
    @CurrentUser() user: { id: string },
    @Param('id') id: string,
  ) {
    return this.stays.confirmCheckout(user.id, id);
  }
}
