import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PersonDocument = Person & Document;

@Schema({ _id: false })
export class PersonTimelineEvent {
  @Prop({ required: true, type: Date, default: Date.now })
  timestamp: Date;

  @Prop({ required: true, type: String })
  event: 'ENTRY' | 'EXIT' | 'DWELL' | 'TRANSITION';

  @Prop({ required: true, type: String })
  zone_name: string;

  @Prop({ type: String })
  camera_code: string;

  @Prop({ type: String })
  description?: string;
}

@Schema({
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'persons',
})
export class Person {
  @Prop({ required: true, unique: true, trim: true, index: true })
  person_id: string; // e.g. PERSON-001, PERSON-002

  @Prop({ required: true, trim: true, default: 'Người được nhận diện' })
  name: string;

  @Prop({ type: String, trim: true })
  camera_id: string;

  @Prop({ type: String, default: '' })
  avatar_url?: string;

  @Prop({ type: String, default: '#00f0ff' })
  dominant_color?: string;

  @Prop({ type: String, default: 'Áo thun' })
  upper_clothing?: string;

  @Prop({ type: String, default: 'Quần dài' })
  lower_clothing?: string;

  @Prop({ type: Number, default: 95.0 })
  confidence: number;

  @Prop({ type: Date, default: Date.now })
  first_seen_at: Date;

  @Prop({ type: Date, default: Date.now })
  last_seen_at: Date;

  @Prop({ type: String, default: 'Chưa xác định' })
  current_zone: string;

  @Prop({ type: Boolean, default: true, index: true })
  is_present: boolean;

  @Prop({ type: Boolean, default: false })
  is_locked: boolean; // Locked identity (never re-assigned or deleted)

  @Prop({ type: String, trim: true })
  notes?: string;

  @Prop({ type: Number, default: 0 })
  total_dwell_seconds: number;

  @Prop({ type: [PersonTimelineEvent], default: [] })
  timeline: PersonTimelineEvent[];

  @Prop({ type: Object, default: {} })
  body_attributes?: Record<string, any>;
}

export const PersonSchema = SchemaFactory.createForClass(Person);
