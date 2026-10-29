import { IsString, IsNotEmpty, IsArray, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateZoneDto {
  @ApiProperty({ description: 'Name of the zone', example: 'Khu vực để xe' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'Camera ID or Code', example: 'CAM-IMOU-01' })
  @IsString()
  @IsNotEmpty()
  camera_id: string;

  @ApiPropertyOptional({ description: 'Zone type', default: 'POLYGON' })
  @IsString()
  @IsOptional()
  type?: 'POLYGON' | 'RECTANGLE';

  @ApiProperty({ description: 'Normalized points [[x, y], ...]', example: [[0.1, 0.1], [0.5, 0.1], [0.5, 0.6], [0.1, 0.6]] })
  @IsArray()
  @IsNotEmpty()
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
}

export class SaveBatchZonesDto {
  @ApiProperty({ description: 'Camera ID or Code', example: 'CAM-IMOU-01' })
  @IsString()
  @IsNotEmpty()
  camera_id: string;

  @ApiProperty({ description: 'List of zones to save' })
  @IsArray()
  zones: CreateZoneDto[];
}
