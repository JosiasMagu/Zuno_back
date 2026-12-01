import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PropertyStatus } from '@prisma/client';

import { CloudinaryService } from '../../../shared/cloudinary/cloudinary.service';
import { PrismaService } from '../../../shared/db/prisma.service';
import { PropertiesService } from './properties.service';

/** Fotos por imóvel. Uma casa precisa de mais do que um equipamento. */
const MAX_PHOTOS_PER_PROPERTY = 15;

/** Fotos por pedido de upload múltiplo. */
export const MAX_PHOTOS_PER_UPLOAD = 5;

const BACK_TO_REVIEW =
  ' Como as fotos mudaram, o imóvel volta à revisão antes de ficar público.';

const NOT_FOUND = 'Imóvel não encontrado.';

@Injectable()
export class PropertyPhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly properties: PropertiesService,
  ) {}

  async upload(
    userId: string,
    propertyId: string,
    files: Express.Multer.File[],
  ) {
    if (!files || files.length === 0) {
      throw new BadRequestException('Nenhum ficheiro enviado.');
    }

    if (files.length > MAX_PHOTOS_PER_UPLOAD) {
      throw new BadRequestException(
        `Máximo de ${MAX_PHOTOS_PER_UPLOAD} fotos por envio. Faz envios separados para mais.`,
      );
    }

    const { property, viewer } = await this.managed(
      userId,
      propertyId,
      'Não tens permissão para adicionar fotos a este imóvel.',
    );

    const current = await this.prisma.propertyPhoto.findMany({
      where: { propertyId },
      select: { order: true },
    });
    const remaining = MAX_PHOTOS_PER_PROPERTY - current.length;

    if (files.length > remaining) {
      throw new BadRequestException(
        remaining > 0
          ? `Só podes adicionar mais ${remaining} foto(s). O imóvel já tem ${current.length}.`
          : `Limite máximo de ${MAX_PHOTOS_PER_PROPERTY} fotos por imóvel atingido.`,
      );
    }

    const startOrder =
      current.length > 0 ? Math.max(...current.map((p) => p.order)) + 1 : 0;

    const uploaded = await Promise.all(
      files.map((file) =>
        this.cloudinary.uploadPropertyPhoto(file, propertyId),
      ),
    );

    const photos = await this.prisma.$transaction(
      uploaded.map((result, index) =>
        this.prisma.propertyPhoto.create({
          data: {
            propertyId,
            url: result.url,
            publicId: result.publicId,
            // A primeira foto de um imóvel sem fotos fica a principal.
            isPrimary: current.length === 0 && index === 0,
            order: startOrder + index,
          },
        }),
      ),
    );

    const backToReview = await this.properties.reviewAfterPhotoChange({
      actorId: userId,
      actorRole: viewer.role,
      property,
      addedPhotos: true,
    });

    return {
      message: `${photos.length} foto(s) adicionada(s) com sucesso.${backToReview ? BACK_TO_REVIEW : ''}`,
      data: photos.map((photo) => ({
        id: photo.id,
        url: photo.url,
        isPrimary: photo.isPrimary,
        order: photo.order,
      })),
    };
  }

  async setPrimary(userId: string, propertyId: string, photoId: string) {
    await this.managed(
      userId,
      propertyId,
      'Não tens permissão para esta operação.',
    );
    await this.photoOf(propertyId, photoId);

    await this.prisma.$transaction([
      this.prisma.propertyPhoto.updateMany({
        where: { propertyId, isPrimary: true },
        data: { isPrimary: false },
      }),
      this.prisma.propertyPhoto.update({
        where: { id: photoId },
        data: { isPrimary: true },
      }),
    ]);

    return {
      message: 'Foto principal definida com sucesso.',
      data: { id: photoId, isPrimary: true },
    };
  }

  /**
   * Apaga a foto. Se era a principal, a seguinte na ordem passa a sê-lo.
   * Tirar uma foto não manda o imóvel à revisão, salvo se estava rejeitado.
   */
  async remove(userId: string, propertyId: string, photoId: string) {
    const { property, viewer } = await this.managed(
      userId,
      propertyId,
      'Não tens permissão para apagar esta foto.',
    );
    const photo = await this.photoOf(propertyId, photoId);

    await Promise.all([
      photo.publicId
        ? this.cloudinary.deletePhoto(photo.publicId)
        : Promise.resolve(),
      this.prisma.propertyPhoto.delete({ where: { id: photoId } }),
    ]);

    if (photo.isPrimary) {
      const next = await this.prisma.propertyPhoto.findFirst({
        where: { propertyId },
        orderBy: { order: 'asc' },
      });

      if (next) {
        await this.prisma.propertyPhoto.update({
          where: { id: next.id },
          data: { isPrimary: true },
        });
      }
    }

    const backToReview = await this.properties.reviewAfterPhotoChange({
      actorId: userId,
      actorRole: viewer.role,
      property,
      addedPhotos: false,
    });

    return {
      message: backToReview
        ? 'Foto removida. O imóvel foi enviado de novo para revisão.'
        : 'Foto removida com sucesso.',
    };
  }

  /** As fotos de um imóvel da pesquisa. */
  async list(propertyId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { status: true },
    });

    if (!property || property.status !== PropertyStatus.ACTIVE) {
      throw new NotFoundException(NOT_FOUND);
    }

    const photos = await this.prisma.propertyPhoto.findMany({
      where: { propertyId },
      orderBy: [{ isPrimary: 'desc' }, { order: 'asc' }],
    });

    return {
      message: 'Fotos obtidas com sucesso.',
      data: photos.map((photo) => ({
        id: photo.id,
        url: photo.url,
        isPrimary: photo.isPrimary,
        order: photo.order,
      })),
    };
  }

  private async managed(
    userId: string,
    propertyId: string,
    forbiddenMessage: string,
  ) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { id: true, ownerId: true, status: true },
    });

    if (!property || property.status === PropertyStatus.DELETED) {
      throw new NotFoundException(NOT_FOUND);
    }

    const viewer = await this.properties.assertManager(
      userId,
      property.ownerId,
      forbiddenMessage,
    );

    return { property, viewer };
  }

  private async photoOf(propertyId: string, photoId: string) {
    const photo = await this.prisma.propertyPhoto.findFirst({
      where: { id: photoId, propertyId },
    });

    if (!photo) {
      throw new NotFoundException('Foto não encontrada.');
    }

    return photo;
  }
}
