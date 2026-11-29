import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  DEFAULT_ZONE_ACTIVITY_GROUP,
  DEFAULT_ZONE_CAPACITY,
  DEFAULT_ZONE_DWELL_THRESHOLD_MIN,
  DEFAULT_ZONE_THRESHOLD,
  Zone,
  ZoneDocument,
} from './schemas/zone.schema';
import { CreateZoneDto, SaveBatchZonesDto } from './dto/create-zone.dto';
import { UpdateZoneDto } from './dto/update-zone.dto';

function normalizeZoneOutput(raw: any): any {
  const plain = typeof raw?.toObject === 'function' ? raw.toObject() : { ...raw };
  const idStr = plain._id ? plain._id.toString() : plain.id || plain.zone_id || plain.name;

  return {
    ...plain,
    zone_id: idStr,
    id: idStr,
    activity_group: plain.activity_group || DEFAULT_ZONE_ACTIVITY_GROUP,
    zone_capacity:
      typeof plain.zone_capacity === 'number' && plain.zone_capacity >= 1
        ? plain.zone_capacity
        : DEFAULT_ZONE_CAPACITY,
    zone_threshold:
      typeof plain.zone_threshold === 'number' && plain.zone_threshold >= 1
        ? plain.zone_threshold
        : DEFAULT_ZONE_THRESHOLD,
    dwell_threshold_min:
      typeof plain.dwell_threshold_min === 'number' && plain.dwell_threshold_min >= 1
        ? plain.dwell_threshold_min
        : DEFAULT_ZONE_DWELL_THRESHOLD_MIN,
    is_active: plain.is_active !== false,
  };
}

function sanitizePolygonPoints(points: number[][]): number[][] {
  if (!Array.isArray(points) || points.length < 3) {
    throw new BadRequestException('Vùng quan sát phải có ít nhất 3 đỉnh tọa độ hợp lệ.');
  }

  return points.map((pair) => {
    if (!Array.isArray(pair) || pair.length < 2) {
      throw new BadRequestException('Mỗi đỉnh vùng phải là cặp tọa độ [x, y].');
    }
    const x = Number(pair[0]);
    const y = Number(pair[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new BadRequestException('Tọa độ đỉnh vùng phải là số thực hữu hạn.');
    }
    const clampedX = Math.max(0, Math.min(1, Math.round(x * 10000) / 10000));
    const clampedY = Math.max(0, Math.min(1, Math.round(y * 10000) / 10000));
    return [clampedX, clampedY];
  });
}

@Injectable()
export class ZoneService {
  private readonly logger = new Logger(ZoneService.name);

  constructor(
    @InjectModel(Zone.name)
    private readonly zoneModel: Model<ZoneDocument>,
  ) {}

  private async execFind(filter: Record<string, any>): Promise<any[]> {
    const query: any = this.zoneModel.find(filter);
    if (typeof query?.lean === 'function') {
      const leaned = query.lean();
      return typeof leaned?.exec === 'function' ? leaned.exec() : leaned;
    }
    return query;
  }

  async findByCameraId(cameraId?: string): Promise<any[]> {
    const filter = cameraId ? { camera_id: cameraId } : {};
    const zones = (await this.execFind(filter)) || [];
    return zones.map((z: any) => normalizeZoneOutput(z));
  }

  async findById(id: string): Promise<any> {
    const query: any = this.zoneModel.findById(id);
    const zone = typeof query?.exec === 'function' ? await query.exec() : await query;
    if (!zone) {
      throw new NotFoundException(`Zone #${id} not found`);
    }
    return normalizeZoneOutput(zone);
  }

  async create(createZoneDto: CreateZoneDto): Promise<any> {
    const points = sanitizePolygonPoints(createZoneDto.points);
    const created = new this.zoneModel({
      ...createZoneDto,
      points,
      activity_group: createZoneDto.activity_group || DEFAULT_ZONE_ACTIVITY_GROUP,
      zone_capacity: createZoneDto.zone_capacity ?? DEFAULT_ZONE_CAPACITY,
      zone_threshold: createZoneDto.zone_threshold ?? DEFAULT_ZONE_THRESHOLD,
      dwell_threshold_min:
        createZoneDto.dwell_threshold_min ?? DEFAULT_ZONE_DWELL_THRESHOLD_MIN,
      is_active: createZoneDto.is_active !== false,
    });
    const saved = await created.save();
    this.logger.log(`Created zone: ${saved.name} for camera ${saved.camera_id}`);
    return normalizeZoneOutput(saved);
  }

  async saveBatch(dto: SaveBatchZonesDto): Promise<any[]> {
    const { camera_id, zones } = dto;

    const preparedDocs = (zones || []).map((z) => ({
      name: z.name.trim(),
      camera_id,
      type: z.type || 'POLYGON',
      points: sanitizePolygonPoints(z.points),
      color: z.color || '#8271cf',
      is_active: z.is_active !== false,
      description: z.description,
      activity_group: z.activity_group?.trim() || DEFAULT_ZONE_ACTIVITY_GROUP,
      zone_capacity:
        typeof z.zone_capacity === 'number' && z.zone_capacity >= 1
          ? Math.round(z.zone_capacity)
          : DEFAULT_ZONE_CAPACITY,
      zone_threshold:
        typeof z.zone_threshold === 'number' && z.zone_threshold >= 1 && z.zone_threshold <= 100
          ? Math.round(z.zone_threshold)
          : DEFAULT_ZONE_THRESHOLD,
      dwell_threshold_min:
        typeof z.dwell_threshold_min === 'number' && z.dwell_threshold_min >= 1
          ? Math.round(z.dwell_threshold_min)
          : DEFAULT_ZONE_DWELL_THRESHOLD_MIN,
    }));

    const delQuery: any = this.zoneModel.deleteMany({ camera_id });
    if (typeof delQuery?.exec === 'function') {
      await delQuery.exec();
    } else {
      await delQuery;
    }

    if (preparedDocs.length > 0) {
      await this.zoneModel.insertMany(preparedDocs);
    }

    this.logger.log(`Batch saved ${preparedDocs.length} zones for camera ${camera_id}`);
    return this.findByCameraId(camera_id);
  }

  async update(id: string, updateZoneDto: UpdateZoneDto): Promise<any> {
    const payload: Record<string, any> = { ...updateZoneDto };
    if (payload.points !== undefined) {
      payload.points = sanitizePolygonPoints(payload.points);
    }

    const query: any = this.zoneModel.findByIdAndUpdate(
      id,
      { $set: payload },
      { new: true },
    );
    const updated = typeof query?.exec === 'function' ? await query.exec() : await query;
    if (!updated) {
      throw new NotFoundException(`Zone #${id} not found`);
    }
    return normalizeZoneOutput(updated);
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const query: any = this.zoneModel.findByIdAndDelete(id);
    const result = typeof query?.exec === 'function' ? await query.exec() : await query;
    if (!result) {
      throw new NotFoundException(`Zone #${id} not found`);
    }
    return { deleted: true };
  }

  /**
   * Non-destructive migration helper: fills missing zone configuration fields on legacy documents.
   */
  async backfillMissingDefaults(): Promise<{ matchedCount: number; modifiedCount: number }> {
    const missingFilter = {
      $or: [
        { activity_group: { $exists: false } },
        { zone_capacity: { $exists: false } },
        { zone_threshold: { $exists: false } },
        { dwell_threshold_min: { $exists: false } },
      ],
    };

    const existing = (await this.execFind(missingFilter)) || [];
    let modified = 0;

    for (const doc of existing) {
      const patch: Record<string, any> = {};
      if (!doc.activity_group) patch.activity_group = DEFAULT_ZONE_ACTIVITY_GROUP;
      if (typeof doc.zone_capacity !== 'number') patch.zone_capacity = DEFAULT_ZONE_CAPACITY;
      if (typeof doc.zone_threshold !== 'number') patch.zone_threshold = DEFAULT_ZONE_THRESHOLD;
      if (typeof doc.dwell_threshold_min !== 'number') {
        patch.dwell_threshold_min = DEFAULT_ZONE_DWELL_THRESHOLD_MIN;
      }
      if (Object.keys(patch).length > 0) {
        await this.zoneModel.updateOne({ _id: doc._id }, { $set: patch });
        modified += 1;
      }
    }

    return { matchedCount: existing.length, modifiedCount: modified };
  }
}
