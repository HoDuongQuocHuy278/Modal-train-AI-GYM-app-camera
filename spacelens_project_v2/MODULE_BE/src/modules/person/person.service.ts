import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Person, PersonDocument } from './schemas/person.schema';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

const MAX_TIMELINE_EVENTS = 200;

@Injectable()
export class PersonService {
  private readonly logger = new Logger(PersonService.name);

  constructor(
    @InjectModel(Person.name)
    private readonly personModel: Model<PersonDocument>,
  ) {}

  async findAll(cameraId?: string): Promise<Person[]> {
    const filter: any = {};
    if (cameraId) {
      filter.camera_id = cameraId;
    }
    return this.personModel.find(filter).sort({ last_seen_at: -1 }).exec();
  }

  async findByPersonId(personId: string): Promise<PersonDocument> {
    const person = await this.personModel
      .findOne({
        $or: [
          { person_id: personId },
          { _id: personId.match(/^[0-9a-fA-F]{24}$/) ? personId : null },
        ],
      })
      .exec();

    if (!person) {
      throw new NotFoundException(`Person with ID ${personId} not found`);
    }
    return person;
  }

  private async mergeExistingDetection(
    existing: PersonDocument,
    dto: CreatePersonDto,
    now: Date,
  ): Promise<Person> {
    const prevSeenMs = existing.last_seen_at
      ? new Date(existing.last_seen_at).getTime()
      : now.getTime();
    const elapsedSec = Math.round((now.getTime() - prevSeenMs) / 1000);
    if (elapsedSec >= 1 && elapsedSec <= 15) {
      existing.total_dwell_seconds = (existing.total_dwell_seconds || 0) + elapsedSec;
    }

    existing.last_seen_at = now;
    existing.is_present = dto.is_present !== undefined ? dto.is_present : true;
    if (dto.confidence !== undefined) existing.confidence = dto.confidence;
    if (dto.camera_id) existing.camera_id = dto.camera_id;
    if (dto.avatar_url && (!existing.avatar_url || existing.avatar_url === '/camera-reference.png')) {
      existing.avatar_url = dto.avatar_url;
    }
    if (dto.dominant_color) existing.dominant_color = dto.dominant_color;
    if (dto.upper_clothing) existing.upper_clothing = dto.upper_clothing;
    if (dto.lower_clothing) existing.lower_clothing = dto.lower_clothing;
    if (dto.body_attributes) existing.body_attributes = dto.body_attributes;

    // Record zone change without duplicate events on unchanged zone
    if (
      dto.current_zone &&
      dto.current_zone !== 'Chưa xác định' &&
      dto.current_zone !== existing.current_zone
    ) {
      existing.timeline.unshift({
        timestamp: now,
        event: !existing.current_zone || existing.current_zone === 'Chưa xác định' ? 'ENTRY' : 'TRANSITION',
        zone_name: dto.current_zone,
        camera_code: dto.camera_id || existing.camera_id,
        description: `Di chuyển sang ${dto.current_zone}`,
      });
      if (existing.timeline.length > MAX_TIMELINE_EVENTS) {
        existing.timeline = existing.timeline.slice(0, MAX_TIMELINE_EVENTS);
      }
      existing.current_zone = dto.current_zone;
    }

    return existing.save();
  }

  async upsertDetection(dto: CreatePersonDto): Promise<Person> {
    const query: any = this.personModel.findOne({ person_id: dto.person_id });
    const existing = typeof query?.exec === 'function' ? await query.exec() : await query;

    const now = new Date();

    if (existing) {
      return this.mergeExistingDetection(existing, dto, now);
    }

    const newPerson = new this.personModel({
      ...dto,
      name: dto.name || `Người #${dto.person_id.replace('PERSON-', '')}`,
      first_seen_at: now,
      last_seen_at: now,
      is_present: true,
      current_zone: dto.current_zone || 'Chưa xác định',
      total_dwell_seconds: 0,
      timeline: [
        {
          timestamp: now,
          event: 'ENTRY',
          zone_name: dto.current_zone || 'Khu vực giám sát',
          camera_code: dto.camera_id || 'CAM-01',
          description: 'Hệ thống AI phát hiện lần đầu trong ngày',
        },
      ],
    });

    try {
      const saved = await newPerson.save();
      this.logger.log(`Registered new person dossier: ${saved.person_id} (${saved.name})`);
      return saved;
    } catch (err: any) {
      // Handle race condition when concurrent upserts try inserting the same person_id
      if (err?.code === 11000) {
        const retryQuery: any = this.personModel.findOne({ person_id: dto.person_id });
        const raceWinner =
          typeof retryQuery?.exec === 'function' ? await retryQuery.exec() : await retryQuery;
        if (raceWinner) {
          return this.mergeExistingDetection(raceWinner, dto, now);
        }
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdatePersonDto): Promise<Person> {
    const updated = await this.personModel
      .findOneAndUpdate(
        {
          $or: [
            { person_id: id },
            { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null },
          ],
        },
        { $set: dto },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new NotFoundException(`Person ${id} not found`);
    }
    return updated;
  }

  async recordEvent(
    personId: string,
    event: 'ENTRY' | 'EXIT' | 'DWELL' | 'TRANSITION',
    zoneName: string,
    cameraCode?: string,
  ): Promise<Person> {
    const person = await this.findByPersonId(personId);
    person.timeline.unshift({
      timestamp: new Date(),
      event,
      zone_name: zoneName,
      camera_code: cameraCode || person.camera_id,
      description: `${event} tại ${zoneName}`,
    });
    if (person.timeline.length > MAX_TIMELINE_EVENTS) {
      person.timeline = person.timeline.slice(0, MAX_TIMELINE_EVENTS);
    }
    if (event === 'EXIT') {
      person.is_present = false;
    }
    return person.save();
  }

  async delete(id: string): Promise<{ deleted: boolean }> {
    const result = await this.personModel
      .findOneAndDelete({
        $or: [
          { person_id: id },
          { _id: id.match(/^[0-9a-fA-F]{24}$/) ? id : null },
        ],
      })
      .exec();

    if (!result) {
      throw new NotFoundException(`Person ${id} not found`);
    }
    return { deleted: true };
  }
}
