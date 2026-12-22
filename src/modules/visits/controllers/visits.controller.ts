import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';

import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import {
  CreateVisitDto,
  FindVisitsQueryDto,
  ReportVisitNoShowDto,
  ResolveVisitNoShowDto,
  VisitReasonDto,
} from '../dto/visit.dto';
import { VisitsService } from '../services/visits.service';

type Me = { id: string };

@ApiTags('Visits')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  @Throttle({ global: { ttl: 60_000, limit: 10 } })
  @ApiOperation({
    summary: 'Pedir uma visita a uma casa para arrendar',
    description:
      'Cria a visita e o pagamento da taxa (50 MZN). O dono só a vê depois de a taxa estar paga. Uma visita em aberto por cliente e por casa.',
  })
  @ApiResponse({
    status: 201,
    description: 'Visita pedida; falta pagar a taxa.',
  })
  @ApiResponse({
    status: 400,
    description: 'Hora inválida ou casa sem visitas.',
  })
  @ApiResponse({
    status: 409,
    description: 'Já há uma visita em aberto a esta casa.',
  })
  request(@CurrentUser() user: Me, @Body() dto: CreateVisitDto) {
    return this.visits.request(user.id, dto);
  }

  @Get('me')
  @ApiOperation({ summary: 'As visitas que pedi' })
  findMine(@CurrentUser() user: Me, @Query() query: FindVisitsQueryDto) {
    return this.visits.findMine(user.id, query);
  }

  @Get('hosting')
  @ApiOperation({ summary: 'As visitas pagas às minhas casas' })
  findHosting(@CurrentUser() user: Me, @Query() query: FindVisitsQueryDto) {
    return this.visits.findHosting(user.id, query);
  }

  @Get('admin/reported')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Faltas de donos reportadas, por decidir (admin)' })
  findReported(@CurrentUser() user: Me, @Query() query: FindVisitsQueryDto) {
    return this.visits.findReported(user.id, query);
  }

  @Get(':id')
  @ApiParam({ name: 'id' })
  @ApiOperation({ summary: 'Uma visita (cliente, dono ou admin)' })
  findOne(@CurrentUser() user: Me, @Param('id', ParseUUIDPipe) id: string) {
    return this.visits.findOne(user.id, id);
  }

  @Patch(':id/confirm')
  @ApiOperation({ summary: 'O dono confirma a visita paga' })
  confirm(@CurrentUser() user: Me, @Param('id', ParseUUIDPipe) id: string) {
    return this.visits.confirm(user.id, id);
  }

  @Patch(':id/decline')
  @ApiOperation({ summary: 'O dono recusa a visita; a taxa volta ao cliente' })
  decline(
    @CurrentUser() user: Me,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VisitReasonDto,
  ) {
    return this.visits.decline(user.id, id, dto);
  }

  @Patch(':id/cancel')
  @ApiOperation({
    summary: 'Cancelar a visita (cliente ou dono)',
    description:
      'O cliente cancela sem custo até o dono confirmar; depois, a taxa fica para a Zuno. O dono que cancela devolve a taxa e, se já tinha confirmado, leva uma falta.',
  })
  cancel(
    @CurrentUser() user: Me,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VisitReasonDto,
  ) {
    return this.visits.cancel(user.id, id, dto);
  }

  @Patch(':id/complete')
  @ApiOperation({ summary: 'O cliente confirma que a visita aconteceu' })
  complete(@CurrentUser() user: Me, @Param('id', ParseUUIDPipe) id: string) {
    return this.visits.complete(user.id, id);
  }

  @Patch(':id/report-no-show')
  @ApiOperation({
    summary: 'O cliente diz que o dono não apareceu (até 24 h depois da hora)',
  })
  reportNoShow(
    @CurrentUser() user: Me,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReportVisitNoShowDto,
  ) {
    return this.visits.reportNoShow(user.id, id, dto);
  }

  @Patch(':id/resolve-no-show')
  @UseGuards(RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'O admin decide uma falta reportada' })
  resolveNoShow(
    @CurrentUser() user: Me,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveVisitNoShowDto,
  ) {
    return this.visits.resolveNoShow(user.id, id, dto);
  }
}
