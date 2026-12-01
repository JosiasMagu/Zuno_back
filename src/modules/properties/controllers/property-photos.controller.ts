import {
  Controller,
  Delete,
  Get,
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
import {
  MAX_PHOTOS_PER_UPLOAD,
  PropertyPhotosService,
} from '../services/property-photos.service';

@ApiTags('Property Photos')
@Controller('properties/:propertyId/photos')
export class PropertyPhotosController {
  constructor(private readonly photos: PropertyPhotosService) {}

  @Get()
  @ApiOperation({ summary: 'Fotos de um imóvel (público)' })
  @ApiParam({ name: 'propertyId', description: 'ID do imóvel' })
  @ApiResponse({ status: 200, description: 'Fotos obtidas.' })
  list(@Param('propertyId') propertyId: string) {
    return this.photos.list(propertyId);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: MAX_IMAGE_BYTES } }),
  )
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Adicionar uma foto',
    description:
      'Campo do formulário: "photo". Máximo 5MB; JPEG, PNG ou WEBP. Uma foto nova num imóvel aprovado devolve-o à revisão.',
  })
  @ApiParam({ name: 'propertyId', description: 'ID do imóvel' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { photo: { type: 'string', format: 'binary' } },
      required: ['photo'],
    },
  })
  @ApiResponse({ status: 201, description: 'Foto adicionada.' })
  uploadOne(
    @CurrentUser() user: { id: string },
    @Param('propertyId') propertyId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.photos.upload(user.id, propertyId, file ? [file] : []);
  }

  @Post('upload-multiple')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(
    FilesInterceptor('photos', MAX_PHOTOS_PER_UPLOAD, {
      limits: { fileSize: MAX_IMAGE_BYTES },
    }),
  )
  @ApiBearerAuth('access-token')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: `Adicionar até ${MAX_PHOTOS_PER_UPLOAD} fotos de uma vez`,
    description: 'Campo do formulário: "photos" (lista).',
  })
  @ApiParam({ name: 'propertyId', description: 'ID do imóvel' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        photos: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
      required: ['photos'],
    },
  })
  @ApiResponse({ status: 201, description: 'Fotos adicionadas.' })
  uploadMany(
    @CurrentUser() user: { id: string },
    @Param('propertyId') propertyId: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.photos.upload(user.id, propertyId, files ?? []);
  }

  @Patch(':photoId/set-primary')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Definir a foto principal' })
  @ApiParam({ name: 'propertyId', description: 'ID do imóvel' })
  @ApiParam({ name: 'photoId', description: 'ID da foto' })
  @ApiResponse({ status: 200, description: 'Foto principal definida.' })
  setPrimary(
    @CurrentUser() user: { id: string },
    @Param('propertyId') propertyId: string,
    @Param('photoId') photoId: string,
  ) {
    return this.photos.setPrimary(user.id, propertyId, photoId);
  }

  @Delete(':photoId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Apagar foto',
    description: 'Se era a principal, a seguinte na ordem passa a sê-lo.',
  })
  @ApiParam({ name: 'propertyId', description: 'ID do imóvel' })
  @ApiParam({ name: 'photoId', description: 'ID da foto' })
  @ApiResponse({ status: 200, description: 'Foto removida.' })
  remove(
    @CurrentUser() user: { id: string },
    @Param('propertyId') propertyId: string,
    @Param('photoId') photoId: string,
  ) {
    return this.photos.remove(user.id, propertyId, photoId);
  }
}
