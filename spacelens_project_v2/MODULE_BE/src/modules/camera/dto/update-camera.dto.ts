import { PartialType, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsBoolean, IsEnum, IsString, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { AiProcessInfoDto, CreateCameraDto } from './create-camera.dto';
import { CAMERA_STATUSES, CameraStatusType } from '../constants/camera.constants';

export class UpdateCameraDto extends PartialType(CreateCameraDto) {
  @ApiPropertyOptional({ enum: CAMERA_STATUSES })
  @IsOptional()
  @IsEnum(CAMERA_STATUSES)
  status?: CameraStatusType;

  @ApiPropertyOptional({ type: AiProcessInfoDto, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @ValidateNested()
  @Type(() => AiProcessInfoDto)
  ai_process_info?: AiProcessInfoDto | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  last_error_message?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
