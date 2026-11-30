import {
  Body,
  Controller,
  Delete,
  Param,
  Patch,
  Post,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { UploadServicePhotoDto } from '../dto/upload-service-photo.dto';
import { UploadServicePhotosBatchDto } from '../dto/upload-service-photos-batch.dto';
import { ServicePhotosService } from '../services/service-photos.service';
import {
  ApiData,
  ApiDataList,
  ApiMessage,
} from '../../../shared/openapi/api-envelope';
import {
  PrimaryPhoto,
  UploadedPhoto,
} from '../../../shared/moderation/listing.response';

@ApiTags('Service Photos')
@Controller('service-photos')
@UseGuards(JwtAuthGuard)
export class ServicePhotosController {
  constructor(private readonly photosService: ServicePhotosService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: undefined,
      limits: { fileSize: MAX_IMAGE_BYTES },
    }),
  )
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload de uma foto',
    description:
      'Campos: "photo" (ficheiro), "serviceId" (uuid), "isPrimary" (opcional).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photo: { type: 'string', format: 'binary' },
        serviceId: { type: 'string', format: 'uuid' },
        isPrimary: { type: 'boolean' },
      },
      required: ['photo', 'serviceId'],
    },
  })
  @ApiData(UploadedPhoto, {
    status: 201,
    description: 'Foto adicionada com sucesso.',
  })
  @ApiResponse({
    status: 400,
    description: 'Ficheiro inválido ou limite atingido.',
  })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  @ApiResponse({ status: 404, description: 'Serviço não encontrado.' })
  uploadOne(
    @CurrentUser() user: { id: string },
    @Body() dto: UploadServicePhotoDto,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.photosService.uploadPhoto(
      user.id,
      dto.serviceId,
      file,
      dto.isPrimary ?? false,
    );
  }

  @Post('upload-multiple')
  @UseInterceptors(
    FilesInterceptor('photos', 5, {
      storage: undefined,
      limits: { fileSize: MAX_IMAGE_BYTES },
    }),
  )
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload de múltiplas fotos (até 5 por vez)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photos: { type: 'array', items: { type: 'string', format: 'binary' } },
        serviceId: { type: 'string', format: 'uuid' },
      },
      required: ['photos', 'serviceId'],
    },
  })
  @ApiDataList(UploadedPhoto, {
    status: 201,
    description: 'Fotos adicionadas com sucesso.',
  })
  @ApiResponse({ status: 400, description: 'Ficheiros inválidos.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  @ApiResponse({ status: 404, description: 'Serviço não encontrado.' })
  uploadMultiple(
    @CurrentUser() user: { id: string },
    @Body() dto: UploadServicePhotosBatchDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.photosService.uploadMultiplePhotos(
      user.id,
      dto.serviceId,
      files,
    );
  }

  @Patch(':photoId/set-primary')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Definir foto como principal' })
  @ApiParam({ name: 'photoId' })
  @ApiData(PrimaryPhoto, {
    description: 'Foto principal definida com sucesso.',
  })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Foto não encontrada.' })
  setPrimary(
    @CurrentUser() user: { id: string },
    @Param('photoId') photoId: string,
  ) {
    return this.photosService.setPrimary(user.id, photoId);
  }

  @Delete(':photoId')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Apagar foto' })
  @ApiParam({ name: 'photoId' })
  @ApiMessage({ description: 'Foto removida com sucesso.' })
  @ApiResponse({ status: 403, description: 'Sem permissão.' })
  @ApiResponse({ status: 404, description: 'Foto não encontrada.' })
  deletePhoto(
    @CurrentUser() user: { id: string },
    @Param('photoId') photoId: string,
  ) {
    return this.photosService.deletePhoto(user.id, photoId);
  }
}
