import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ZoneService } from './zone.service';
import { CreateZoneDto, SaveBatchZonesDto } from './dto/create-zone.dto';
import { UpdateZoneDto } from './dto/update-zone.dto';

@ApiTags('Zones')
@Controller('zones')
export class ZoneController {
  constructor(private readonly zoneService: ZoneService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all zones or filter by camera_id' })
  async findAll(@Query('camera_id') cameraId?: string) {
    const data = await this.zoneService.findByCameraId(cameraId);
    return data;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new monitoring zone' })
  async create(@Body() createZoneDto: CreateZoneDto) {
    const data = await this.zoneService.create(createZoneDto);
    return {
      message: 'Zone created successfully',
      data,
    };
  }

  @Post('batch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Save batch zones for a camera' })
  async saveBatch(@Body() saveBatchDto: SaveBatchZonesDto) {
    const data = await this.zoneService.saveBatch(saveBatchDto);
    return {
      message: 'Batch zones saved successfully',
      data,
    };
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get zone by ID' })
  async findOne(@Param('id') id: string) {
    const data = await this.zoneService.findById(id);
    return {
      message: 'Zone retrieved successfully',
      data,
    };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update zone by ID' })
  async update(
    @Param('id') id: string,
    @Body() updateZoneDto: UpdateZoneDto,
  ) {
    const data = await this.zoneService.update(id, updateZoneDto);
    return {
      message: 'Zone updated successfully',
      data,
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete zone by ID' })
  async remove(@Param('id') id: string) {
    const data = await this.zoneService.remove(id);
    return {
      message: 'Zone deleted successfully',
      data,
    };
  }
}
