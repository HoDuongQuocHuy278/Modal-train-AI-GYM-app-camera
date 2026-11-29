import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ZoneDocument = Zone & Document;

export const DEFAULT_ZONE_ACTIVITY_GROUP = 'Tạ & sức mạnh';
export const DEFAULT_ZONE_CAPACITY = 45;
export const DEFAULT_ZONE_THRESHOLD = 80;
export const DEFAULT_ZONE_DWELL_THRESHOLD_MIN = 45;

@Schema({
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'zones',
})
export class Zone {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true, index: true })
  camera_id: string;

  @Prop({ type: String, enum: ['POLYGON', 'RECTANGLE'], default: 'POLYGON' })
  type: 'POLYGON' | 'RECTANGLE';

  @Prop({ type: [[Number]], required: true })
  points: number[][]; // [[x, y], [x, y], ...] normalized coordinates [0..1]

  @Prop({ type: String, default: '#00f0ff' })
  color: string;

  @Prop({ type: Boolean, default: true })
  is_active: boolean;

  @Prop({ type: String, trim: true })
  description?: string;

  @Prop({ type: String, trim: true, default: DEFAULT_ZONE_ACTIVITY_GROUP })
  activity_group: string;

  @Prop({ type: Number, min: 1, max: 10000, default: DEFAULT_ZONE_CAPACITY })
  zone_capacity: number;

  @Prop({ type: Number, min: 1, max: 100, default: DEFAULT_ZONE_THRESHOLD })
  zone_threshold: number;

  @Prop({ type: Number, min: 1, max: 1440, default: DEFAULT_ZONE_DWELL_THRESHOLD_MIN })
  dwell_threshold_min: number;
}

export const ZoneSchema = SchemaFactory.createForClass(Zone);
