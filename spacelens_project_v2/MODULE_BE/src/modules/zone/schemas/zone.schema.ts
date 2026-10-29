import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ZoneDocument = Zone & Document;

@Schema({
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'zones',
})
export class Zone {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true, index: true })
  camera_id: string;

  @Prop({ type: String, default: 'POLYGON' })
  type: 'POLYGON' | 'RECTANGLE';

  @Prop({ type: [[Number]], required: true })
  points: number[][]; // [[x, y], [x, y], ...] normalized coordinates [0..1]

  @Prop({ type: String, default: '#00f0ff' })
  color: string;

  @Prop({ type: Boolean, default: true })
  is_active: boolean;

  @Prop({ type: String, trim: true })
  description?: string;
}

export const ZoneSchema = SchemaFactory.createForClass(Zone);
