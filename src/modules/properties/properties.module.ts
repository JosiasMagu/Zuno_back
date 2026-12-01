import { Module } from '@nestjs/common';

import { CloudinaryModule } from '../../shared/cloudinary/cloudinary.module';
import { AuthModule } from '../auth/auth.module';
import { PropertiesController } from './controllers/properties.controller';
import { PropertyPhotosController } from './controllers/property-photos.controller';
import { PropertiesService } from './services/properties.service';
import { PropertyPhotosService } from './services/property-photos.service';

@Module({
  imports: [AuthModule, CloudinaryModule],
  controllers: [PropertiesController, PropertyPhotosController],
  providers: [PropertiesService, PropertyPhotosService],
  exports: [PropertiesService],
})
export class PropertiesModule {}
