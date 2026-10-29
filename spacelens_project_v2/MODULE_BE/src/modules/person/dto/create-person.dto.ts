import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsNumber, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePersonDto {
  @ApiProperty({ description: 'Unique Person ID', example: 'PERSON-001' })
  @IsString()
  @IsNotEmpty()
  person_id: string;

  @ApiPropertyOptional({ description: 'Display Name', default: 'Người được nhận diện' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ description: 'Camera Code or ID' })
  @IsString()
  @IsOptional()
  camera_id?: string;

  @ApiPropertyOptional({ description: 'Avatar Base64 or Image URL' })
  @IsString()
  @IsOptional()
  avatar_url?: string;

  @ApiPropertyOptional({ description: 'Dominant Color HEX' })
  @IsString()
  @IsOptional()
  dominant_color?: string;

  @ApiPropertyOptional({ description: 'Upper clothing type/color' })
  @IsString()
  @IsOptional()
  upper_clothing?: string;

  @ApiPropertyOptional({ description: 'Lower clothing type/color' })
  @IsString()
  @IsOptional()
  lower_clothing?: string;

  @ApiPropertyOptional({ description: 'Detection Confidence Score (%)' })
  @IsNumber()
  @IsOptional()
  confidence?: number;

  @ApiPropertyOptional({ description: 'Current Zone Name' })
  @IsString()
  @IsOptional()
  current_zone?: string;

  @ApiPropertyOptional({ description: 'Presence Status' })
  @IsBoolean()
  @IsOptional()
  is_present?: boolean;

  @ApiPropertyOptional({ description: 'Locked Identity' })
  @IsBoolean()
  @IsOptional()
  is_locked?: boolean;

  @ApiPropertyOptional({ description: 'Custom notes' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ description: 'Initial timeline event' })
  @IsOptional()
  timeline_event?: {
    event: 'ENTRY' | 'EXIT' | 'DWELL' | 'TRANSITION';
    zone_name: string;
    camera_code?: string;
    description?: string;
  };

  @ApiPropertyOptional({ description: 'Fine-grained body and apparel attributes' })
  @IsOptional()
  body_attributes?: Record<string, any>;
}
