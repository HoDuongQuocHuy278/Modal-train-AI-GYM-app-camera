import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsOptional,
  IsNumber,
  IsBoolean,
  Min,
  Max,
  ValidateNested,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CAMERA_CODECS,
  CAMERA_ORIENTATIONS,
  CAMERA_STATUSES,
  CameraStatusType,
  STREAM_SOURCE_TYPES,
  StreamSourceType,
} from '../constants/camera.constants';

export class ResolutionDto {
  @ApiProperty({ example: 1920, description: 'Frame width in pixels' })
  @IsNumber()
  @Min(1)
  width: number;

  @ApiProperty({ example: 1080, description: 'Frame height in pixels' })
  @IsNumber()
  @Min(1)
  height: number;
}

export class AiProcessInfoDto {
  @ApiPropertyOptional({ example: 12345, description: 'OS PID of running AI worker' })
  @IsOptional()
  @IsNumber()
  process_id?: number;

  @ApiPropertyOptional({ description: 'Timestamp when AI worker started' })
  @IsOptional()
  started_at?: Date | string;

  @ApiPropertyOptional({ description: 'Timestamp when AI worker stopped' })
  @IsOptional()
  stopped_at?: Date | string;
}

export class CreateCameraDto {
  @ApiProperty({ example: 'CAM-01-ENTRANCE', description: 'Unique camera code identifier' })
  @IsString()
  @IsNotEmpty({ message: 'camera_code must not be empty' })
  camera_code: string;

  @ApiProperty({ example: 'Main Entrance Camera', description: 'Camera display name' })
  @IsString()
  @IsNotEmpty({ message: 'name must not be empty' })
  name: string;

  @ApiPropertyOptional({ example: 'Monitors main entry and exit zone' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ example: 'LOC_01', description: 'Location / branch identifier' })
  @IsString()
  @IsNotEmpty({ message: 'location_id must not be empty' })
  location_id: string;

  @ApiPropertyOptional({ example: 'FLOOR_01', description: 'Floor identifier' })
  @IsString()
  @IsOptional()
  floor_id?: string;

  @ApiProperty({
    example: 'RTSP',
    enum: STREAM_SOURCE_TYPES,
    description: 'Video feed source type',
  })
  @IsEnum(STREAM_SOURCE_TYPES)
  stream_source_type: StreamSourceType;

  @ApiProperty({
    example: 'rtsp://192.168.1.100:554/live',
    description: 'RTSP URL, VIDEO_FILE path, or WEBCAM index',
  })
  @IsString()
  @IsNotEmpty({ message: 'url_rtsp must not be empty' })
  url_rtsp: string;

  @ApiProperty({ type: ResolutionDto, description: 'Frame resolution dimensions' })
  @ValidateNested()
  @Type(() => ResolutionDto)
  resolution: ResolutionDto;

  @ApiPropertyOptional({ example: 30, description: 'Target frame rate (FPS)', default: 30 })
  @IsNumber()
  @Min(1)
  @Max(120)
  @IsOptional()
  fps?: number = 30;

  @ApiPropertyOptional({
    example: 'H264',
    enum: CAMERA_CODECS,
    default: 'H264',
  })
  @IsEnum(CAMERA_CODECS)
  @IsOptional()
  codec?: 'H264' | 'H265' | 'MJPEG' = 'H264';

  @ApiPropertyOptional({
    example: 'ANGLED',
    enum: CAMERA_ORIENTATIONS,
    default: 'ANGLED',
  })
  @IsEnum(CAMERA_ORIENTATIONS)
  @IsOptional()
  orientation?: 'CEILING' | 'WALL' | 'ANGLED' = 'ANGLED';

  @ApiPropertyOptional({ example: 'READY', enum: CAMERA_STATUSES })
  @IsEnum(CAMERA_STATUSES)
  @IsOptional()
  status?: CameraStatusType = 'READY';

  @ApiPropertyOptional({ description: 'Snapshot image URL / Base64' })
  @IsString()
  @IsOptional()
  snapshot_url?: string;

  @ApiPropertyOptional({ description: 'Last error message reported by stream/probe', nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  last_error_message?: string | null;

  @ApiPropertyOptional({
    type: AiProcessInfoDto,
    nullable: true,
    description: 'AI Process tracking info (pass null to clear)',
  })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @ValidateNested()
  @Type(() => AiProcessInfoDto)
  ai_process_info?: AiProcessInfoDto | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class TestCameraConnectionDto {
  @ApiProperty({
    example: 'rtsp://192.168.1.100:554/live',
    description: 'RTSP URL, VIDEO_FILE path, or WEBCAM index to probe',
  })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập đường dẫn nguồn camera' })
  url_rtsp: string;

  @ApiPropertyOptional({ enum: STREAM_SOURCE_TYPES, default: 'RTSP' })
  @IsOptional()
  @IsEnum(STREAM_SOURCE_TYPES)
  stream_source_type?: StreamSourceType;

  @ApiPropertyOptional({ example: 6, minimum: 1, maximum: 20 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(20)
  timeout_sec?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  include_snapshot?: boolean;
}
