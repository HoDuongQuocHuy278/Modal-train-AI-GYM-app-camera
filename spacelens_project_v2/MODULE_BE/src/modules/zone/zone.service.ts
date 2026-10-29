import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Zone, ZoneDocument } from './schemas/zone.schema';
import { CreateZoneDto, SaveBatchZonesDto } from './dto/create-zone.dto';
import { UpdateZoneDto } from './dto/update-zone.dto';

@Injectable()
export class ZoneService {
  private readonly logger = new Logger(ZoneService.name);

  constructor(
    @InjectModel(Zone.name)
    private readonly zoneModel: Model<ZoneDocument>,
  ) {}

  async findByCameraId(cameraId?: string): Promise<any[]> {
    const filter = cameraId ? { camera_id: cameraId } : {};
    const zones = await this.zoneModel.find(filter).lean().exec();

    // Transform _id to zone_id for direct compatibility with AI analytics_service
    return zones.map((z: any) => ({
      ...z,
      zone_id: z._id ? z._id.toString() : z.name,
      id: z._id ? z._id.toString() : z.name,
    }));
  }

  async findById(id: string): Promise<Zone> {
    const zone = await this.zoneModel.findById(id).exec();
    if (!zone) {
      throw new NotFoundException(`Zone #${id} not found`);
    }
    return zone;
  }

  async create(createZoneDto: CreateZoneDto): Promise<Zone> {
    const created = new this.zoneModel(createZoneDto);
    const saved = await created.save();
    this.logger.log(`Created zone: ${saved.name} for camera ${saved.camera_id}`);
    return saved;
  }

  async saveBatch(dto: SaveBatchZonesDto): Promise<any[]> {
    const { camera_id, zones } = dto;
    // Remove existing zones for this camera
    await this.zoneModel.deleteMany({ camera_id }).exec();

    // Insert new zones
    if (zones && zones.length > 0) {
      const docs = zones.map((z) => ({
        ...z,
        camera_id,
        is_active: z.is_active !== undefined ? z.is_active : true,
      }));
      await this.zoneModel.insertMany(docs);
    }

    this.logger.log(`Batch saved ${zones.length} zones for camera ${camera_id}`);
    return this.findByCameraId(camera_id);
  }

  async update(id: string, updateZoneDto: UpdateZoneDto): Promise<Zone> {
    const updated = await this.zoneModel
      .findByIdAndUpdate(id, updateZoneDto, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException(`Zone #${id} not found`);
    }
    return updated;
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const result = await this.zoneModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Zone #${id} not found`);
    }
    return { deleted: true };
  }
}
