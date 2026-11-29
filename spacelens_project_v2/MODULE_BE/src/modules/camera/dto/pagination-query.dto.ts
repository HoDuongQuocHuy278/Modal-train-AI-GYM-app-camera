import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsInt,
  Min,
  Max,
  IsString,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CAMERA_STATUSES, CameraStatusType } from '../constants/camera.constants';

export class PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Current page number (1-based)',
    example: 1,
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Number of records per page (max 200)',
    example: 24,
    default: 24,
    minimum: 1,
    maximum: 200,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number = 24;

  @ApiPropertyOptional({
    description: 'Search keyword matching camera name or camera code',
    example: 'CAM-01',
  })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Filter by physical location / floor identifier',
    example: 'Tầng L1',
  })
  @IsOptional()
  @IsString()
  location_id?: string;

  @ApiPropertyOptional({
    description: 'Field name to sort by',
    example: 'created_at',
    default: 'created_at',
  })
  @IsOptional()
  @IsString()
  sort?: string = 'created_at';

  @ApiPropertyOptional({
    description: 'Sort direction order',
    enum: ['asc', 'desc'],
    default: 'desc',
  })
  @IsOptional()
  @IsString()
  @IsIn(['asc', 'desc', 'ASC', 'DESC'])
  sortOrder?: 'asc' | 'desc' = 'desc';

  @ApiPropertyOptional({
    description: 'Filter by operational status',
    enum: CAMERA_STATUSES,
  })
  @IsOptional()
  @IsIn([...CAMERA_STATUSES])
  status?: CameraStatusType;
}
