import {
  Body,
  Controller,
  HttpCode,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { MAX_IMAGE_BYTES } from '../../../shared/cloudinary/cloudinary.service';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { CurrentAuthUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ChangePayoutNumberDto } from '../dto/change-payout-number.dto';
import { DeleteAccountDto } from '../dto/delete-account.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { SavePushTokenDto } from '../dto/save-push-token.dto';
import { SuspendUserDto } from '../dto/suspend-user.dto';
import { AccountDeletionService } from '../services/account-deletion.service';
import { UsersService } from '../services/users.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly accountDeletion: AccountDeletionService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Obter perfil do utilizador autenticado' })
  @ApiResponse({ status: 200, description: 'Perfil obtido com sucesso.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  getMe(@CurrentUser() user: { id: string }) {
    return this.usersService.getMe(user.id);
  }

  @Get('welcome-offer')
  @ApiOperation({
    summary: 'Desconto de boas-vindas (público)',
    description: 'Se a promoção está ligada e quanto vale.',
  })
  @ApiResponse({ status: 200, description: 'Estado da promoção.' })
  getPublicWelcomeOffer() {
    return this.usersService.getWelcomeOffer();
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/welcome-offer')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Desconto de boas-vindas',
    description:
      'Se a conta ainda tem o desconto da primeira reserva, e quanto vale. Aplica-se sozinho ao reservar.',
  })
  @ApiResponse({ status: 200, description: 'Estado do desconto.' })
  getWelcomeOffer(@CurrentUser() user: { id: string }) {
    return this.usersService.getWelcomeOffer(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Atualizar perfil do utilizador autenticado' })
  @ApiBody({ type: UpdateUserDto })
  @ApiResponse({ status: 200, description: 'Perfil actualizado com sucesso.' })
  @ApiResponse({ status: 400, description: 'Dados inválidos.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  updateMe(@CurrentUser() user: { id: string }, @Body() dto: UpdateUserDto) {
    return this.usersService.updateMe(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/avatar')
  @Throttle({ global: { ttl: 3_600_000, limit: 10 } })
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Carregar a foto de perfil',
    description:
      'Substitui a foto anterior. Para a tirar, envia avatarUrl vazio em PATCH /users/me.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { photo: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  @ApiResponse({ status: 201, description: 'Foto de perfil actualizada.' })
  @ApiResponse({ status: 400, description: 'Ficheiro inválido.' })
  setAvatar(
    @CurrentUser() user: { id: string },
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.usersService.setAvatar(user.id, file);
  }

  @UseGuards(JwtAuthGuard)
  @Put('me/payout-number')
  @ApiBearerAuth('access-token')
  @Throttle({ global: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Alterar o número de recebimento',
    description:
      'Exige a password actual da conta. Fica em auditoria e o dono é avisado por push.',
  })
  @ApiBody({ type: ChangePayoutNumberDto })
  @ApiResponse({
    status: 200,
    description: 'Número de recebimento actualizado.',
  })
  @ApiResponse({
    status: 400,
    description: 'Número inválido ou password actual incorrecta.',
  })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  @ApiResponse({
    status: 429,
    description: 'Número bloqueado por tentativas falhadas.',
  })
  changePayoutNumber(
    @CurrentUser() user: CurrentAuthUser,
    @Body() dto: ChangePayoutNumberDto,
  ) {
    return this.usersService.changePayoutNumber(user.id, user.sessionId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/deletion')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'O que ainda impede eliminar a conta',
    description:
      'Reservas, estadias, serviços ou visitas em curso, dinheiro retido e pagamentos por receber.',
  })
  @ApiResponse({ status: 200, description: '{ canDelete, blockers[] }.' })
  deletionCheck(@CurrentUser() user: { id: string }) {
    return this.accountDeletion.check(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/delete')
  @HttpCode(200)
  @ApiBearerAuth('access-token')
  @Throttle({ global: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Eliminar a conta',
    description:
      'Exige a password actual. Apaga os dados pessoais, retira os anúncios e termina as sessões. Pagamentos, ledger e auditoria ficam, sem os dados pessoais.',
  })
  @ApiBody({ type: DeleteAccountDto })
  @ApiResponse({ status: 200, description: 'Conta eliminada.' })
  @ApiResponse({ status: 400, description: 'Palavra-passe actual incorrecta.' })
  @ApiResponse({ status: 403, description: 'Conta de administrador.' })
  @ApiResponse({
    status: 409,
    description: 'Há coisas em curso (details.blockers).',
  })
  deleteMe(@CurrentUser() user: { id: string }, @Body() dto: DeleteAccountDto) {
    return this.accountDeletion.delete(user.id, dto.currentPassword);
  }

  @UseGuards(JwtAuthGuard)
  @Post('push-token')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Guardar token push do dispositivo' })
  @ApiBody({ type: SavePushTokenDto })
  @ApiResponse({ status: 201, description: 'Token guardado com sucesso.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  savePushToken(
    @CurrentUser() user: { id: string },
    @Body() dto: SavePushTokenDto,
  ) {
    return this.usersService.savePushToken(user.id, dto.token);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter perfil público de um utilizador por ID' })
  @ApiParam({ name: 'id', description: 'ID do utilizador' })
  @ApiResponse({
    status: 200,
    description: 'Perfil público obtido com sucesso.',
  })
  @ApiResponse({ status: 404, description: 'Utilizador não encontrado.' })
  getPublicProfile(@Param('id') id: string) {
    return this.usersService.getPublicProfile(id);
  }

  // Moderação de utilizadores (ADMIN)

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id/suspend')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: '[ADMIN] Suspender utilizador',
    description:
      'Define isActive=false. O utilizador deixa de poder autenticar e a sua sessão actual é invalidada nas próximas operações. Suspender ADMINs por esta via não é permitido.',
  })
  @ApiParam({ name: 'id', description: 'ID do utilizador a suspender' })
  @ApiBody({ type: SuspendUserDto })
  @ApiResponse({ status: 200, description: 'Utilizador suspenso com sucesso.' })
  @ApiResponse({
    status: 400,
    description: 'Já suspenso, conta admin, ou auto-suspensão.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Utilizador não encontrado.' })
  suspend(
    @CurrentUser() admin: { id: string },
    @Param('id') id: string,
    @Body() dto: SuspendUserDto,
  ) {
    return this.usersService.suspend(admin.id, id, dto.reason);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch(':id/reactivate')
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: '[ADMIN] Reactivar utilizador suspenso',
    description: 'Restaura isActive=true.',
  })
  @ApiParam({ name: 'id', description: 'ID do utilizador a reactivar' })
  @ApiResponse({
    status: 200,
    description: 'Utilizador reactivado com sucesso.',
  })
  @ApiResponse({ status: 400, description: 'Utilizador já está activo.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Utilizador não encontrado.' })
  reactivate(@CurrentUser() admin: { id: string }, @Param('id') id: string) {
    return this.usersService.reactivate(admin.id, id);
  }
}
