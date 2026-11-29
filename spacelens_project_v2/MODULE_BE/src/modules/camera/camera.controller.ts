import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Get,
  Param,
  Query,
  Patch,
  Delete,
  Req,
  Res,
  ParseBoolPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { CameraService } from './camera.service';
import {
  CreateCameraDto,
  TestCameraConnectionDto,
} from './dto/create-camera.dto';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { UpdateCameraDto } from './dto/update-camera.dto';
import { ZONE_DELETE_POLICIES, ZoneDeletePolicy } from './constants/camera.constants';

@ApiTags('Cameras')
@Controller('cameras')
export class CameraController {
  constructor(private readonly cameraService: CameraService) {}

  @Post('test-connection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Probe camera stream connectivity via AI service without exposing secrets in URL' })
  async testConnection(@Body() dto: TestCameraConnectionDto) {
    const data = await this.cameraService.testConnectionDirect(dto);
    return {
      message: data.message || (data.ok ? 'Kết nối thành công' : 'Kết nối thất bại'),
      data,
    };
  }

  @Post('sync-status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Synchronize camera AI statuses between MongoDB and AI Tracking Service' })
  async syncStatus() {
    const data = await this.cameraService.syncAiStatus();
    return {
      message: `Đã đồng bộ trạng thái (${data.active_ai_count} luồng AI đang chạy)`,
      data,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new camera' })
  async create(@Body() createCameraDto: CreateCameraDto) {
    const data = await this.cameraService.create(createCameraDto);
    return {
      message: 'Camera registered successfully',
      data,
    };
  }

  @Get('all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get list of cameras with pagination and search' })
  async findAll(@Query() paginationQueryDto: PaginationQueryDto) {
    const result = await this.cameraService.findAll(paginationQueryDto);
    return {
      message: 'Get camera list successfully',
      data: result.items,
      meta: result.pagination,
    };
  }

  @Get(':id/dependencies')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check running AI process and linked zones before deleting camera' })
  async getDependencies(@Param('id') id: string) {
    const data = await this.cameraService.getDependencies(id);
    return {
      message: 'Camera dependencies retrieved successfully',
      data,
    };
  }

  @Post(':id/test-connection')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Probe connectivity for an existing camera using its stored source URL' })
  async testExistingConnection(
    @Param('id') id: string,
    @Body() body?: { saveSnapshot?: boolean; timeoutSec?: number },
  ) {
    const data = await this.cameraService.testExistingCameraConnection(id, body);
    return {
      message: data.probe?.message || 'Hoàn tất kiểm tra kết nối',
      data,
    };
  }

  @Get(':id/snapshot')
  @ApiOperation({ summary: 'Proxy single JPEG snapshot from AI service without exposing RTSP credentials' })
  async getSnapshot(@Param('id') id: string, @Res() res: Response) {
    const { buffer, contentType } = await this.cameraService.getSnapshotBuffer(id);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.status(HttpStatus.OK).send(buffer);
  }

  @Get(':id/live')
  @ApiOperation({ summary: 'Proxy live MJPEG stream from AI service without exposing RTSP credentials' })
  async getLiveStream(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const abortController = new AbortController();
    const onClose = () => abortController.abort();
    req.on('close', onClose);
    res.on('close', onClose);

    try {
      const upstream = await this.cameraService.openLiveStream(id, abortController.signal);
      const contentType =
        upstream.headers.get('content-type') ||
        'multipart/x-mixed-replace; boundary=frame';

      res.writeHead(HttpStatus.OK, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      res.on('error', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch (err) {
      req.off('close', onClose);
      res.off('close', onClose);
      if (abortController.signal.aborted && res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }
      throw err;
    }
  }

  @Post(':id/ai/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start real AI tracking worker for camera and persist PID in MongoDB' })
  async startAi(@Param('id') id: string) {
    const data = await this.cameraService.startAi(id);
    return {
      message: `Đã bật AI Tracking cho camera ${data.camera_code}`,
      data,
    };
  }

  @Post(':id/ai/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Stop AI tracking worker and clear ai_process_info in MongoDB' })
  async stopAi(
    @Param('id') id: string,
    @Query('force', new ParseBoolPipe({ optional: true })) force?: boolean,
  ) {
    const data = await this.cameraService.stopAi(id, Boolean(force));
    return {
      message: `Đã tắt AI Tracking cho camera ${data.camera_code}`,
      data,
    };
  }

  @Get(':id/ai/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check and synchronize real AI worker status for a single camera' })
  async getAiStatus(@Param('id') id: string) {
    const data = await this.cameraService.getSingleCameraAiStatus(id);
    return {
      message: 'Retrieved live AI status',
      data,
    };
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get camera details by ID' })
  async findOne(@Param('id') id: string) {
    const data = await this.cameraService.findById(id);
    return {
      message: 'Camera details retrieved successfully',
      data,
    };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update camera details by ID' })
  async update(
    @Param('id') id: string,
    @Body() updateCameraDto: UpdateCameraDto,
  ) {
    const data = await this.cameraService.update(id, updateCameraDto);
    return {
      message: 'Camera updated successfully',
      data,
    };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete camera by ID safely (stops AI and enforces zone handling policy)' })
  async remove(
    @Param('id') id: string,
    @Query('zonePolicy') rawZonePolicy?: string,
    @Query('force', new ParseBoolPipe({ optional: true })) force?: boolean,
  ) {
    const zonePolicy: ZoneDeletePolicy =
      rawZonePolicy && (ZONE_DELETE_POLICIES as readonly string[]).includes(rawZonePolicy)
        ? (rawZonePolicy as ZoneDeletePolicy)
        : 'block';

    const data = await this.cameraService.remove(id, {
      zonePolicy,
      force: Boolean(force),
    });
    return {
      message: 'Camera deleted successfully',
      data,
    };
  }
}
