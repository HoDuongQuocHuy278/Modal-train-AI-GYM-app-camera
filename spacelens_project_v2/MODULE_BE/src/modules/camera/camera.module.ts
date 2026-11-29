import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Camera, CameraSchema } from './schemas/camera.schema';
import { Zone, ZoneSchema } from '../zone/schemas/zone.schema';
import { CameraService } from './camera.service';
import { CameraController } from './camera.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Camera.name, schema: CameraSchema },
      { name: Zone.name, schema: ZoneSchema },
    ]),
  ],
  controllers: [CameraController],
  providers: [CameraService],
  exports: [CameraService],
})
export default class CameraModule {}
