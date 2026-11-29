import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  BadGatewayException,
  GatewayTimeoutException,
  Optional,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { Camera, CameraDocument } from './schemas/camera.schema';
import { Zone, ZoneDocument } from '../zone/schemas/zone.schema';
import {
  CreateCameraDto,
  TestCameraConnectionDto,
} from './dto/create-camera.dto';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import { UpdateCameraDto } from './dto/update-camera.dto';
import { ZoneDeletePolicy } from './constants/camera.constants';
import {
  isMaskedPlaceholder,
  maskStreamUrl,
  sanitizeCameraResponse,
} from './utils/rtsp-mask.util';

export interface RemoveCameraOptions {
  zonePolicy?: ZoneDeletePolicy;
  force?: boolean;
}

@Injectable()
export class CameraService {
  private readonly logger = new Logger(CameraService.name);

  constructor(
    @InjectModel(Camera.name)
    private readonly cameraModel: Model<CameraDocument>,
    @Optional()
    @InjectModel(Zone.name)
    private readonly zoneModel?: Model<ZoneDocument>,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  private getAiBaseUrl(): string {
    const raw =
      this.configService?.get<string>('app.aiBaseUrl') ||
      process.env.AI_BASE_URL ||
      'http://127.0.0.1:8500';
    return raw.replace(/\/+$/, '');
  }

  private getDefaultTimeoutMs(): number {
    return (
      this.configService?.get<number>('app.aiTimeoutMs') ||
      Number(process.env.AI_TIMEOUT_MS) ||
      15000
    );
  }

  private async resolveQuery<T = any>(queryOrPromise: any): Promise<T> {
    if (!queryOrPromise) {
      return queryOrPromise;
    }
    if (typeof queryOrPromise.lean === 'function') {
      return queryOrPromise.lean();
    }
    if (typeof queryOrPromise.exec === 'function') {
      return queryOrPromise.exec();
    }
    return queryOrPromise;
  }

  private async fetchAi(
    path: string,
    init: RequestInit & { timeoutMs?: number } = {},
  ): Promise<globalThis.Response> {
    const { timeoutMs = this.getDefaultTimeoutMs(), signal, ...rest } = init;
    const url = `${this.getAiBaseUrl()}${path}`;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal =
      signal && typeof (AbortSignal as any).any === 'function'
        ? (AbortSignal as any).any([signal, timeoutSignal])
        : signal || timeoutSignal;

    return fetch(url, {
      ...rest,
      signal: combinedSignal,
    });
  }

  private async parseAiErrorDetail(res: globalThis.Response): Promise<string> {
    try {
      const text = await res.text();
      if (!text) return `AI Service lỗi HTTP ${res.status}`;
      const json = JSON.parse(text);
      return maskStreamUrl(json.message || json.detail || text);
    } catch {
      return `AI Service phản hồi HTTP ${res.status}`;
    }
  }

  private async findRawById(id: string): Promise<any> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`Định dạng ID camera không hợp lệ: '${id}'`);
    }
    const camera = await this.resolveQuery(this.cameraModel.findById(id));
    if (!camera) {
      throw new NotFoundException(`Không tìm thấy camera với ID '${id}'`);
    }
    return camera;
  }

  private async findLinkedZones(cameraId: string, cameraCode: string): Promise<any[]> {
    if (!this.zoneModel) {
      return [];
    }
    const filter = {
      camera_id: { $in: Array.from(new Set([cameraCode, cameraId].filter(Boolean))) },
    };
    return (await this.resolveQuery<any[]>(this.zoneModel.find(filter))) || [];
  }

  private async stopAiUpstream(camera: any, stopLive = false): Promise<{
    ok: boolean;
    message?: string;
  }> {
    try {
      const res = await this.fetchAi('/api/v1/tracking/stopped', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url_rtsp: camera.url_rtsp,
          stream_source_type: camera.stream_source_type,
          camera_id: camera.camera_code,
          stop_live: stopLive,
        }),
        timeoutMs: 12000,
      });
      if (!res.ok) {
        return { ok: false, message: await this.parseAiErrorDetail(res) };
      }
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || 'Không thể kết nối AI Tracking Service',
      };
    }
  }

  async create(createCameraDto: CreateCameraDto): Promise<Camera> {
    const formattedCode = createCameraDto.camera_code.toUpperCase().trim();
    const existing = await this.cameraModel.findOne({
      camera_code: formattedCode,
    });

    if (existing) {
      throw new ConflictException(
        `Mã camera '${formattedCode}' đã tồn tại trong hệ thống`,
      );
    }

    const urlRtspMasked = maskStreamUrl(
      createCameraDto.url_rtsp,
      createCameraDto.stream_source_type,
    );

    const createdCamera = new this.cameraModel({
      ...createCameraDto,
      camera_code: formattedCode,
      url_rtsp_masked: urlRtspMasked,
      status: createCameraDto.status || 'READY',
      is_active: createCameraDto.is_active ?? true,
    });

    const savedCamera = await createdCamera.save();
    this.logger.log(`Create Camera succeeded: ${savedCamera.camera_code}`);

    return sanitizeCameraResponse(savedCamera);
  }

  async findAll(paginationQueryDto: PaginationQueryDto) {
    const page = Number(paginationQueryDto.page) || 1;
    const limit = Math.min(200, Math.max(1, Number(paginationQueryDto.limit) || 24));
    const skip = (page - 1) * limit;

    const sort = paginationQueryDto.sort || 'created_at';
    const sortOrder = paginationQueryDto.sortOrder?.toLowerCase() === 'asc' ? 1 : -1;
    const sortQuery: Record<string, 1 | -1> = { [sort]: sortOrder };

    const filter: any = {};

    if (paginationQueryDto.search) {
      const cleanSearch = paginationQueryDto.search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { camera_code: { $regex: cleanSearch, $options: 'i' } },
        { name: { $regex: cleanSearch, $options: 'i' } },
        { location_id: { $regex: cleanSearch, $options: 'i' } },
      ];
    }

    if (paginationQueryDto.status) {
      filter.status = paginationQueryDto.status;
    }

    if (paginationQueryDto.location_id && paginationQueryDto.location_id !== 'ALL') {
      filter.location_id = paginationQueryDto.location_id.trim();
    }

    const [rawItems, totalItems] = await Promise.all([
      this.cameraModel.find(filter).sort(sortQuery).skip(skip).limit(limit).lean(),
      this.cameraModel.countDocuments(filter),
    ]);

    const items = (rawItems || []).map((cam) => sanitizeCameraResponse(cam));
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    return {
      items,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findById(id: string): Promise<Camera> {
    const camera = await this.findRawById(id);
    return sanitizeCameraResponse(camera);
  }

  async update(id: string, updateCameraDto: UpdateCameraDto): Promise<Camera> {
    const camera = await this.findRawById(id);

    if (updateCameraDto.camera_code) {
      const formattedCode = updateCameraDto.camera_code.toUpperCase().trim();
      const duplicate = await this.cameraModel.findOne({
        camera_code: formattedCode,
        _id: { $ne: id },
      });

      if (duplicate) {
        throw new ConflictException(
          `Mã camera '${formattedCode}' đã tồn tại trong hệ thống`,
        );
      }
    }

    const setData: Record<string, any> = {};
    const unsetData: Record<string, 1> = {};
    const dtoAny = updateCameraDto as Record<string, any>;

    for (const [key, value] of Object.entries(dtoAny)) {
      if (value === undefined) continue;
      if (key === 'ai_process_info' && value === null) {
        unsetData.ai_process_info = 1;
        continue;
      }
      if (key === 'last_error_message' && value === null) {
        unsetData.last_error_message = 1;
        continue;
      }
      setData[key] = value;
    }

    if (setData.camera_code) {
      setData.camera_code = String(setData.camera_code).toUpperCase().trim();
    }

    const effectiveSourceType =
      setData.stream_source_type || camera.stream_source_type;

    let streamSourceChanged =
      Boolean(setData.stream_source_type) &&
      setData.stream_source_type !== camera.stream_source_type;

    if (typeof setData.url_rtsp === 'string') {
      if (isMaskedPlaceholder(setData.url_rtsp, camera.url_rtsp, camera.url_rtsp_masked)) {
        // User submitted back the masked string without changing password: keep stored raw url_rtsp
        delete setData.url_rtsp;
      } else if (setData.url_rtsp !== camera.url_rtsp) {
        streamSourceChanged = true;
        setData.url_rtsp_masked = maskStreamUrl(setData.url_rtsp, effectiveSourceType);
      } else {
        setData.url_rtsp_masked = maskStreamUrl(camera.url_rtsp, effectiveSourceType);
      }
    } else if (streamSourceChanged) {
      setData.url_rtsp_masked = maskStreamUrl(camera.url_rtsp, effectiveSourceType);
    }

    // Stop active AI worker if source URL/protocol changed so no stale worker keeps running
    if (streamSourceChanged && camera.ai_process_info?.process_id) {
      const stopRes = await this.stopAiUpstream(camera, true);
      if (!stopRes.ok) {
        this.logger.warn(
          `Source changed for ${camera.camera_code}, upstream stop returned: ${stopRes.message}`,
        );
      }
      unsetData.ai_process_info = 1;
      delete setData.ai_process_info;
      if (!setData.status) {
        setData.status = 'READY';
      }
    }

    const mongoUpdate: Record<string, any> = {};
    if (Object.keys(setData).length > 0) {
      mongoUpdate.$set = setData;
    }
    if (Object.keys(unsetData).length > 0) {
      mongoUpdate.$unset = unsetData;
    }

    if (Object.keys(mongoUpdate).length === 0) {
      return sanitizeCameraResponse(camera);
    }

    const updated = await this.resolveQuery(
      this.cameraModel.findByIdAndUpdate(id, mongoUpdate, { new: true }),
    );

    this.logger.log(`Updated camera successfully: ${updated?.camera_code || id}`);
    return sanitizeCameraResponse(updated);
  }

  async getDependencies(id: string) {
    const camera = await this.findRawById(id);
    const linkedZones = await this.findLinkedZones(id, camera.camera_code);
    const processId = camera.ai_process_info?.process_id;

    return {
      camera_id: id,
      camera_code: camera.camera_code,
      name: camera.name,
      ai_running: Boolean(processId && processId > 0),
      process_id: processId ?? null,
      linked_zones_count: linkedZones.length,
      linked_zones: linkedZones.map((z: any) => ({
        _id: z._id?.toString?.() || z.id || '',
        name: z.name,
        camera_id: z.camera_id,
        is_active: z.is_active !== false,
      })),
    };
  }

  async remove(id: string, options: RemoveCameraOptions = {}) {
    const camera = await this.findRawById(id);
    const zonePolicy: ZoneDeletePolicy = options.zonePolicy || 'block';
    const force = Boolean(options.force);

    const linkedZones = await this.findLinkedZones(id, camera.camera_code);
    if (linkedZones.length > 0 && zonePolicy === 'block') {
      throw new ConflictException(
        `Camera ${camera.camera_code} đang có ${linkedZones.length} vùng quan sát (Zone) liên kết. Vui lòng chọn chính sách xử lý vùng (deactivate hoặc delete) trước khi xóa.`,
      );
    }

    let aiStopped = false;
    const hasRunningAi = Boolean(camera.ai_process_info?.process_id);
    if (hasRunningAi) {
      const stopRes = await this.stopAiUpstream(camera, true);
      if (!stopRes.ok && !force) {
        throw new BadGatewayException(
          `Không thể dừng tiến trình AI trước khi xóa camera ${camera.camera_code}: ${stopRes.message}`,
        );
      }
      aiStopped = stopRes.ok;
    }

    let affectedZonesCount = 0;
    if (this.zoneModel && linkedZones.length > 0) {
      const zoneFilter = {
        camera_id: { $in: Array.from(new Set([camera.camera_code, id].filter(Boolean))) },
      };
      if (zonePolicy === 'deactivate') {
        const res = await this.zoneModel.updateMany(zoneFilter, {
          $set: { is_active: false },
        });
        affectedZonesCount = res?.modifiedCount ?? linkedZones.length;
      } else if (zonePolicy === 'delete') {
        const res = await this.zoneModel.deleteMany(zoneFilter);
        affectedZonesCount = res?.deletedCount ?? linkedZones.length;
      }
    }

    const deleted = await this.resolveQuery(this.cameraModel.findByIdAndDelete(id));
    if (!deleted) {
      throw new NotFoundException(`Không tìm thấy camera với ID '${id}'`);
    }

    this.logger.log(
      `Deleted camera ${deleted.camera_code} (aiStopped=${aiStopped}, zonePolicy=${zonePolicy}, affectedZones=${affectedZonesCount})`,
    );

    return {
      deleted: true,
      camera_code: deleted.camera_code,
      ai_stopped: aiStopped,
      zone_policy: zonePolicy,
      affected_zones_count: affectedZonesCount,
    };
  }

  async testConnectionDirect(dto: TestCameraConnectionDto) {
    const maskedUrl = maskStreamUrl(dto.url_rtsp, dto.stream_source_type);
    try {
      const res = await this.fetchAi('/api/v1/tracking/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url_rtsp: dto.url_rtsp,
          stream_source_type: dto.stream_source_type,
          timeout_sec: dto.timeout_sec,
          include_snapshot: Boolean(dto.include_snapshot),
        }),
        timeoutMs: ((dto.timeout_sec || 6) + 5) * 1000,
      });

      if (!res.ok) {
        const detail = await this.parseAiErrorDetail(res);
        return {
          ok: false,
          source_type: dto.stream_source_type || 'RTSP',
          masked_url: maskedUrl,
          error_code: res.status === 504 ? 'TIMEOUT' : 'AI_REQUEST_FAILED',
          message: detail,
        };
      }

      const data = await res.json();
      return {
        ...data,
        masked_url: data?.masked_url || maskedUrl,
      };
    } catch (err: any) {
      const isTimeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      return {
        ok: false,
        source_type: dto.stream_source_type || 'RTSP',
        masked_url: maskedUrl,
        error_code: isTimeout ? 'TIMEOUT' : 'AI_SERVICE_UNAVAILABLE',
        message: isTimeout
          ? 'Quá thời gian chờ phản hồi từ dịch vụ kiểm tra AI.'
          : 'Không thể kết nối đến AI Tracking Service để kiểm tra nguồn camera.',
      };
    }
  }

  async testExistingCameraConnection(
    id: string,
    options: { saveSnapshot?: boolean; timeoutSec?: number } = {},
  ) {
    const camera = await this.findRawById(id);
    const saveSnapshot = options.saveSnapshot ?? true;
    const probe = await this.testConnectionDirect({
      url_rtsp: camera.url_rtsp,
      stream_source_type: camera.stream_source_type,
      timeout_sec: options.timeoutSec,
      include_snapshot: saveSnapshot,
    });

    const isAiRunning = Boolean(camera.ai_process_info?.process_id);
    const setFields: Record<string, any> = {};
    const unsetFields: Record<string, 1> = {};

    if (probe.ok) {
      if (probe.snapshot_base64 && saveSnapshot) {
        setFields.snapshot_url = probe.snapshot_base64;
      }
      if (probe.width > 0 && probe.height > 0) {
        setFields.resolution = { width: probe.width, height: probe.height };
      }
      if (probe.fps > 0 && probe.fps <= 120) {
        setFields.fps = Math.round(probe.fps);
      }
      if (!isAiRunning && ['ERROR', 'RECONNECTING', 'STOPPED'].includes(camera.status)) {
        setFields.status = 'READY';
      }
      unsetFields.last_error_message = 1;
    } else {
      setFields.last_error_message = probe.message || 'Kiểm tra kết nối thất bại';
      if (!isAiRunning && camera.status !== 'ARCHIVED' && camera.status !== 'INACTIVE') {
        setFields.status = 'ERROR';
      }
    }

    const updateQuery: Record<string, any> = {};
    if (Object.keys(setFields).length > 0) updateQuery.$set = setFields;
    if (Object.keys(unsetFields).length > 0) updateQuery.$unset = unsetFields;

    const updated =
      Object.keys(updateQuery).length > 0
        ? await this.resolveQuery(
            this.cameraModel.findByIdAndUpdate(id, updateQuery, { new: true }),
          )
        : camera;

    return {
      probe: {
        ...probe,
        // Keep base64 snapshot inside camera.snapshot_url only to reduce duplicate payload size
        snapshot_base64: undefined,
      },
      camera: sanitizeCameraResponse(updated),
    };
  }

  async startAi(id: string): Promise<Camera> {
    const camera = await this.findRawById(id);
    const zones = await this.findLinkedZones(id, camera.camera_code);
    const activeZones = zones
      .filter((z: any) => z.is_active !== false && Array.isArray(z.points) && z.points.length >= 3)
      .map((z: any) => ({
        zone_id: z._id?.toString?.() || z.zone_id || z.name,
        points: z.points,
      }));

    await this.cameraModel.findByIdAndUpdate(id, {
      $set: { status: 'STARTING' },
      $unset: { last_error_message: 1 },
    });

    try {
      const res = await this.fetchAi('/api/v1/tracking/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url_rtsp: camera.url_rtsp,
          stream_source_type: camera.stream_source_type,
          camera_id: camera.camera_code,
          location_id: camera.location_id,
          list_zone: activeZones,
        }),
        timeoutMs: 20000,
      });

      if (!res.ok) {
        const detail = await this.parseAiErrorDetail(res);
        await this.cameraModel.findByIdAndUpdate(id, {
          $set: { status: 'ERROR', last_error_message: detail },
          $unset: { ai_process_info: 1 },
        });
        throw new BadGatewayException(detail);
      }

      const data = await res.json();
      if (typeof data?.process_id !== 'number' || data.process_id <= 0) {
        const msg =
          data?.message || 'AI Service không trả về process_id hợp lệ khi khởi chạy';
        await this.cameraModel.findByIdAndUpdate(id, {
          $set: { status: 'ERROR', last_error_message: msg },
          $unset: { ai_process_info: 1 },
        });
        throw new BadGatewayException(msg);
      }

      const updated = await this.resolveQuery(
        this.cameraModel.findByIdAndUpdate(
          id,
          {
            $set: {
              status: 'STREAMING',
              ai_process_info: {
                process_id: data.process_id,
                started_at: new Date(data.started_at || Date.now()),
              },
            },
            $unset: { last_error_message: 1 },
          },
          { new: true },
        ),
      );

      this.logger.log(
        `Started AI for camera ${camera.camera_code} with PID=${data.process_id}`,
      );
      return sanitizeCameraResponse(updated);
    } catch (err: any) {
      if (err instanceof BadGatewayException || err instanceof BadRequestException) {
        throw err;
      }
      const errMsg =
        err?.name === 'TimeoutError'
          ? 'Quá thời gian chờ AI Tracking Service khởi động luồng.'
          : 'Không thể kết nối AI Tracking Service để bật nhận diện.';
      await this.cameraModel.findByIdAndUpdate(id, {
        $set: { status: 'ERROR', last_error_message: errMsg },
        $unset: { ai_process_info: 1 },
      });
      throw new BadGatewayException(errMsg);
    }
  }

  async stopAi(id: string, force = false): Promise<Camera> {
    const camera = await this.findRawById(id);
    const stopRes = await this.stopAiUpstream(camera, false);

    if (!stopRes.ok && !force) {
      throw new BadGatewayException(
        `Không thể dừng tiến trình AI trên AI Service: ${stopRes.message}`,
      );
    }

    const updated = await this.resolveQuery(
      this.cameraModel.findByIdAndUpdate(
        id,
        {
          $set: { status: 'STOPPED' },
          $unset: { ai_process_info: 1, last_error_message: 1 },
        },
        { new: true },
      ),
    );

    this.logger.log(`Stopped AI for camera ${camera.camera_code} (force=${force})`);
    return sanitizeCameraResponse(updated);
  }

  async getSingleCameraAiStatus(id: string) {
    const camera = await this.findRawById(id);
    try {
      const res = await this.fetchAi('/api/v1/tracking/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url_rtsp: camera.url_rtsp,
          stream_source_type: camera.stream_source_type,
          camera_id: camera.camera_code,
        }),
        timeoutMs: 8000,
      });

      if (!res.ok) {
        throw new BadGatewayException(await this.parseAiErrorDetail(res));
      }

      const aiStatus = await res.json();
      const dbRunning = Boolean(camera.ai_process_info?.process_id);
      let updatedCam = camera;

      if (dbRunning && !aiStatus.is_running) {
        updatedCam = await this.resolveQuery(
          this.cameraModel.findByIdAndUpdate(
            id,
            {
              $set: { status: 'STOPPED' },
              $unset: { ai_process_info: 1 },
            },
            { new: true },
          ),
        );
      } else if (!dbRunning && aiStatus.is_running && aiStatus.process_id) {
        updatedCam = await this.resolveQuery(
          this.cameraModel.findByIdAndUpdate(
            id,
            {
              $set: {
                status: 'STREAMING',
                ai_process_info: {
                  process_id: aiStatus.process_id,
                  started_at: new Date(aiStatus.started_at || Date.now()),
                },
              },
            },
            { new: true },
          ),
        );
      }

      return {
        ai_status: aiStatus,
        camera: sanitizeCameraResponse(updatedCam),
      };
    } catch (err: any) {
      if (err instanceof BadGatewayException) throw err;
      throw new BadGatewayException(
        'Không thể truy vấn trạng thái thực tế từ AI Tracking Service.',
      );
    }
  }

  async syncAiStatus() {
    let aiPayload: any;
    try {
      const res = await this.fetchAi('/api/v1/tracking/status', {
        method: 'GET',
        timeoutMs: 10000,
      });
      if (!res.ok) {
        throw new BadGatewayException(await this.parseAiErrorDetail(res));
      }
      aiPayload = await res.json();
    } catch (err: any) {
      if (err instanceof BadGatewayException) throw err;
      throw new BadGatewayException(
        'Không thể kết nối AI Tracking Service để đồng bộ trạng thái camera.',
      );
    }

    const activeStreams: any[] = Array.isArray(aiPayload?.streams)
      ? aiPayload.streams.filter((s: any) => s.is_running)
      : [];

    const allCameras: any[] =
      (await this.resolveQuery<any[]>(this.cameraModel.find())) || [];

    let updatedCount = 0;
    for (const cam of allCameras) {
      const camIdStr = cam._id?.toString?.() || '';
      const camMasked =
        cam.url_rtsp_masked || maskStreamUrl(cam.url_rtsp, cam.stream_source_type);

      const matchedStream = activeStreams.find(
        (s) =>
          (s.camera_id &&
            (s.camera_id === cam.camera_code || s.camera_id === camIdStr)) ||
          (s.masked_url && s.masked_url === camMasked),
      );

      const dbHasAi = Boolean(cam.ai_process_info?.process_id);
      if (dbHasAi && !matchedStream) {
        await this.cameraModel.findByIdAndUpdate(cam._id, {
          $set: { status: cam.status === 'STREAMING' ? 'STOPPED' : cam.status },
          $unset: { ai_process_info: 1 },
        });
        updatedCount += 1;
      } else if (!dbHasAi && matchedStream && matchedStream.process_id) {
        await this.cameraModel.findByIdAndUpdate(cam._id, {
          $set: {
            status: 'STREAMING',
            ai_process_info: {
              process_id: matchedStream.process_id,
              started_at: new Date(matchedStream.started_at || Date.now()),
            },
          },
          $unset: { last_error_message: 1 },
        });
        updatedCount += 1;
      }
    }

    return {
      synced: true,
      ai_reachable: true,
      active_ai_count: activeStreams.length,
      updated_count: updatedCount,
    };
  }

  async getSnapshotBuffer(id: string): Promise<{ buffer: Buffer; contentType: string }> {
    const camera = await this.findRawById(id);
    try {
      const res = await this.fetchAi('/api/v1/tracking/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url_rtsp: camera.url_rtsp,
          stream_source_type: camera.stream_source_type,
          timeout_sec: 8,
        }),
        timeoutMs: 12000,
      });

      if (!res.ok) {
        const detail = await this.parseAiErrorDetail(res);
        if (res.status === 504) throw new GatewayTimeoutException(detail);
        if (res.status === 400) throw new BadRequestException(detail);
        throw new BadGatewayException(detail);
      }

      const arrayBuf = await res.arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuf),
        contentType: res.headers.get('content-type') || 'image/jpeg',
      };
    } catch (err: any) {
      if (
        err instanceof GatewayTimeoutException ||
        err instanceof BadRequestException ||
        err instanceof BadGatewayException
      ) {
        throw err;
      }
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new GatewayTimeoutException('Quá thời gian chụp ảnh snapshot từ camera.');
      }
      throw new BadGatewayException(
        'Không thể lấy snapshot từ AI Tracking Service.',
      );
    }
  }

  async openLiveStream(id: string, signal?: AbortSignal): Promise<globalThis.Response> {
    const camera = await this.findRawById(id);
    try {
      const res = await this.fetchAi('/api/v1/tracking/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url_rtsp: camera.url_rtsp,
          stream_source_type: camera.stream_source_type,
        }),
        signal,
        timeoutMs: 15000,
      });

      if (!res.ok || !res.body) {
        const detail = await this.parseAiErrorDetail(res);
        if (res.status === 504) throw new GatewayTimeoutException(detail);
        if (res.status === 400) throw new BadRequestException(detail);
        throw new BadGatewayException(detail);
      }

      return res;
    } catch (err: any) {
      if (
        err instanceof GatewayTimeoutException ||
        err instanceof BadRequestException ||
        err instanceof BadGatewayException
      ) {
        throw err;
      }
      if (err?.name === 'AbortError') {
        throw err;
      }
      if (err?.name === 'TimeoutError') {
        throw new GatewayTimeoutException('Quá thời gian mở luồng video trực tiếp.');
      }
      throw new BadGatewayException(
        'Không thể mở luồng trực tiếp qua AI Tracking Service.',
      );
    }
  }
}
