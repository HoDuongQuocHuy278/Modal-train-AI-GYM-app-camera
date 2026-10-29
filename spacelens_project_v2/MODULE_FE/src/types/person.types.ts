export interface PersonTimelineEvent {
  timestamp: string;
  event: 'ENTRY' | 'EXIT' | 'DWELL' | 'TRANSITION';
  zone_name: string;
  camera_code?: string;
  description?: string;
}

export interface BodyAttributes {
  upper_clothing?: string;
  upper_color_hex?: string;
  upper_color_name?: string;
  lower_clothing?: string;
  lower_color_hex?: string;
  lower_color_name?: string;
  aspect_ratio?: number;
  posture?: string;
  has_backpack?: boolean;
  has_hat?: boolean;
  sharpness?: number;
  gender_pred?: 'Nam' | 'Nữ' | 'Chưa xác định';
  age_bracket?: 'Trẻ em' | 'Thanh niên (18-35)' | 'Trung niên (35-55)' | 'Người cao tuổi';
  reid_cosine_similarity?: number;
  reid_model_name?: string;
}

export interface PersonProfile {
  _id?: string;
  person_id: string; // e.g. PERSON-001
  name: string;
  camera_id: string;
  avatar_url?: string;
  dominant_color?: string;
  upper_clothing?: string;
  lower_clothing?: string;
  confidence: number;
  first_seen_at: string;
  last_seen_at: string;
  current_zone: string;
  is_present: boolean;
  is_locked: boolean;
  notes?: string;
  total_dwell_seconds: number;
  timeline: PersonTimelineEvent[];
  body_attributes?: BodyAttributes;
}

export interface LivePersonDetection {
  id: string;
  person_id: string;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  confidence: number;
  dominant_color?: string;
  avatar?: string;
  zone_name?: string;
  body_attributes?: BodyAttributes;
}
