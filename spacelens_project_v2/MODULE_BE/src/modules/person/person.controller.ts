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
import { PersonService } from './person.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

@ApiTags('Persons')
@Controller('persons')
export class PersonController {
  constructor(private readonly personService: PersonService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all recognized persons of the day' })
  async findAll(@Query('camera_id') cameraId?: string) {
    const data = await this.personService.findAll(cameraId);
    return data;
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get person detail dossier and movement timeline' })
  async findOne(@Param('id') id: string) {
    const data = await this.personService.findByPersonId(id);
    return {
      message: 'Person dossier retrieved successfully',
      data,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register or update live person detection' })
  async upsert(@Body() createPersonDto: CreatePersonDto) {
    const data = await this.personService.upsertDetection(createPersonDto);
    return {
      message: 'Person detection synced successfully',
      data,
    };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update person details (name, notes, locked tag)' })
  async update(
    @Param('id') id: string,
    @Body() updatePersonDto: UpdatePersonDto,
  ) {
    const data = await this.personService.update(id, updatePersonDto);
    return {
      message: 'Person updated successfully',
      data,
    };
  }

  @Post(':id/event')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Record movement event in person timeline' })
  async recordEvent(
    @Param('id') id: string,
    @Body()
    body: {
      event: 'ENTRY' | 'EXIT' | 'DWELL' | 'TRANSITION';
      zone_name: string;
      camera_code?: string;
    },
  ) {
    const data = await this.personService.recordEvent(
      id,
      body.event,
      body.zone_name,
      body.camera_code,
    );
    return {
      message: 'Event logged in timeline',
      data,
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete person record' })
  async remove(@Param('id') id: string) {
    const data = await this.personService.delete(id);
    return {
      message: 'Person dossier deleted successfully',
      data,
    };
  }
}
