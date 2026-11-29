import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateZoneDto {
  @ApiProperty({ description: 'Name of the zone', example: 'Khu vực tạ tự do' })
  @IsString()
  @IsNotEmpty({ message: 'Tên vùng không được để trống' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ description: 'Camera ID or Code', example: 'CAM-IMOU-01' })
  @IsString()
  @IsNotEmpty({ message: 'camera_id không được để trống' })
  camera_id: string;

  @ApiPropertyOptional({ description: 'Zone type', default: 'POLYGON', enum: ['POLYGON', 'RECTANGLE'] })
  @IsOptional()
  @IsIn(['POLYGON', 'RECTANGLE'])
  type?: 'POLYGON' | 'RECTANGLE';

  @ApiProperty({
    description: 'Normalized points [[x, y], ...] (at least 3 vertices)',
    example: [
      [0.1, 0.1],
      [0.5, 0.1],
      [0.5, 0.6],
      [0.1, 0.6],
    ],
  })
  @IsArray()
  @ArrayMinSize(3, { message: 'Vùng quan sát phải có ít nhất 3 đỉnh' })
  points: number[][];

  @ApiPropertyOptional({ description: 'Display color HEX', default: '#00f0ff' })
  @IsString()
  @IsOptional()
  color?: string;

  @ApiPropertyOptional({ description: 'Active status', default: true })
  @IsBoolean()
  @IsOptional()
  is_active?: boolean;

  @ApiPropertyOptional({ description: 'Description or notes' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Activity group classification', example: 'Tạ & sức mạnh' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  activity_group?: string;

  @ApiPropertyOptional({ description: 'Maximum people capacity of the zone', example: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Sức chứa vùng phải >= 1' })
  @Max(10000)
  zone_capacity?: number;

  @ApiPropertyOptional({ description: 'Alert occupancy threshold (%)', example: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Ngưỡng cảnh báo phải từ 1% đến 100%' })
  @Max(100, { message: 'Ngưỡng cảnh báo phải từ 1% đến 100%' })
  zone_threshold?: number;

  @ApiPropertyOptional({ description: 'Alert dwell threshold (minutes)', example: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Ngưỡng lưu lại phải >= 1 phút' })
  @Max(1440)
  dwell_threshold_min?: number;
}

export class BatchZoneItemDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  _id?: string;

  @IsOptional()
  @IsString()
  zone_id?: string;

  @IsString()
  @IsNotEmpty({ message: 'Tên vùng không được để trống' })
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  camera_id?: string;

  @IsOptional()
  @IsIn(['POLYGON', 'RECTANGLE'])
  type?: 'POLYGON' | 'RECTANGLE';

  @IsArray()
  @ArrayMinSize(3, { message: 'Vùng quan sát phải có ít nhất 3 đỉnh' })
  points: number[][];

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  activity_group?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Sức chứa vùng phải >= 1' })
  @Max(10000)
  zone_capacity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Ngưỡng cảnh báo phải từ 1% đến 100%' })
  @Max(100, { message: 'Ngưỡng cảnh báo phải từ 1% đến 100%' })
  zone_threshold?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Ngưỡng lưu lại phải >= 1 phút' })
  @Max(1440)
  dwell_threshold_min?: number;
}

export class SaveBatchZonesDto {
  @ApiProperty({ description: 'Camera ID or Code', example: 'CAM-IMOU-01' })
  @IsString()
  @IsNotEmpty()
  camera_id: string;

  @ApiProperty({ description: 'List of zones to save', type: [BatchZoneItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BatchZoneItemDto)
  zones: BatchZoneItemDto[];
}
