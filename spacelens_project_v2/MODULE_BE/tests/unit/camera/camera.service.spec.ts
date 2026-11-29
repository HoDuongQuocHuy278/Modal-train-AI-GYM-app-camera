import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CameraService } from '../../../src/modules/camera/camera.service';

describe('CameraService Unit & Business Logic Tests', () => {
  let service: CameraService;
  let mockCameraModel: any;
  let mockZoneModel: any;
  let mockConfigService: any;
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;

    mockCameraModel = {
      findOne: jest.fn(),
      find: jest.fn(),
      findById: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findByIdAndDelete: jest.fn(),
      countDocuments: jest.fn(),
    };

    mockZoneModel = {
      find: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
      updateMany: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
      deleteMany: jest.fn().mockResolvedValue({ deletedCount: 0 }),
    };

    mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'app.aiBaseUrl') return 'http://ai-tracking:8000';
        if (key === 'app.aiTimeoutMs') return 10000;
        return undefined;
      }),
    };

    service = new CameraService(
      mockCameraModel as any,
      mockZoneModel as any,
      mockConfigService as any,
    );
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('Service should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('Business Rule: create() & masking', () => {
    it('Rule 1: Should throw ConflictException when camera_code already exists', async () => {
      mockCameraModel.findOne.mockResolvedValue({ camera_code: 'CAM_FRONT_GATE' });

      const dto = {
        name: 'Front Gate Camera',
        camera_code: 'cam_front_gate',
        url_rtsp: 'rtsp://192.168.1.100:554/live',
      } as any;

      await expect(service.create(dto)).rejects.toThrow(ConflictException);
      expect(mockCameraModel.findOne).toHaveBeenCalledWith({
        camera_code: 'CAM_FRONT_GATE',
      });
    });

    it('Rule 2: Should uppercase camera_code, mask RTSP password in response, and default READY', async () => {
      mockCameraModel.findOne.mockResolvedValue(null);

      const mockSave = jest.fn().mockResolvedValue({
        _id: '507f1f77bcf86cd799439011',
        name: 'Front Gate Camera',
        camera_code: 'CAM_FRONT_GATE',
        stream_source_type: 'RTSP',
        url_rtsp: 'rtsp://admin:SecretPass123@192.168.1.100:554/live',
        url_rtsp_masked: 'rtsp://admin:***@192.168.1.100:554/live',
        status: 'READY',
        is_active: true,
      });

      const mockConstructor: any = jest.fn().mockImplementation((payload) => ({
        ...payload,
        save: mockSave,
      }));
      mockConstructor.findOne = mockCameraModel.findOne;
      (service as any).cameraModel = mockConstructor;

      const dto = {
        name: 'Front Gate Camera',
        camera_code: 'cam_front_gate',
        stream_source_type: 'RTSP',
        url_rtsp: 'rtsp://admin:SecretPass123@192.168.1.100:554/live',
      } as any;

      const result: any = await service.create(dto);
      expect(result.camera_code).toBe('CAM_FRONT_GATE');
      expect(result.status).toBe('READY');
      expect(result.is_active).toBe(true);
      expect(result.url_rtsp).toBe('rtsp://admin:***@192.168.1.100:554/live');
      expect(result.url_rtsp_masked).toBe('rtsp://admin:***@192.168.1.100:554/live');
      expect(result.has_credentials).toBe(true);
      expect(JSON.stringify(result)).not.toContain('SecretPass123');
      expect(mockSave).toHaveBeenCalled();
    });
  });

  describe('Business Rule: findAll() pagination (>10 cameras) & findById()', () => {
    it('Rule 3: Should throw BadRequestException when ID format is invalid ObjectId', async () => {
      await expect(service.findById('invalid-mongo-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('Rule 4: Should throw NotFoundException when camera does not exist', async () => {
      const validObjectId = '507f1f77bcf86cd799439011';
      mockCameraModel.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      });

      await expect(service.findById(validObjectId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('Rule 5: Should return masked camera data when camera exists', async () => {
      const validObjectId = '507f1f77bcf86cd799439011';
      const mockCameraData = {
        _id: validObjectId,
        name: 'Front Gate Camera',
        camera_code: 'CAM_FRONT_GATE',
        status: 'READY',
        url_rtsp: 'rtsp://user:MySecret@192.168.1.10:554/ch0',
      };

      mockCameraModel.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockCameraData),
      });

      const result: any = await service.findById(validObjectId);
      expect(result.camera_code).toBe('CAM_FRONT_GATE');
      expect(result.url_rtsp).toBe('rtsp://user:***@192.168.1.10:554/ch0');
      expect(JSON.stringify(result)).not.toContain('MySecret');
    });

    it('Rule 5b: Should paginate >10 cameras and support location_id filter', async () => {
      const cams = Array.from({ length: 12 }, (_, idx) => ({
        _id: `507f1f77bcf86cd7994390${String(idx + 10)}`,
        camera_code: `CAM-${idx + 1}`,
        name: `Camera ${idx + 1}`,
        location_id: 'Tầng L1',
        status: 'READY',
        url_rtsp: 'rtsp://admin:pass@10.0.0.1:554/live',
      }));

      const leanMock = jest.fn().mockResolvedValue(cams);
      const limitMock = jest.fn().mockReturnValue({ lean: leanMock });
      const skipMock = jest.fn().mockReturnValue({ limit: limitMock });
      const sortMock = jest.fn().mockReturnValue({ skip: skipMock });
      mockCameraModel.find.mockReturnValue({ sort: sortMock });
      mockCameraModel.countDocuments.mockResolvedValue(25);

      const res = await service.findAll({
        page: 1,
        limit: 12,
        location_id: 'Tầng L1',
      });

      expect(mockCameraModel.find).toHaveBeenCalledWith(
        expect.objectContaining({ location_id: 'Tầng L1' }),
      );
      expect(res.items.length).toBe(12);
      expect(res.pagination).toEqual({
        page: 1,
        limit: 12,
        totalItems: 25,
        totalPages: 3,
        hasNext: true,
        hasPrev: false,
      });
      expect(JSON.stringify(res.items)).not.toContain(':pass@');
    });
  });

  describe('Business Rule: update() & clearing ai_process_info', () => {
    it('Rule 6: Should translate ai_process_info: null to MongoDB $unset and preserve masked password', async () => {
      const validObjectId = '507f1f77bcf86cd799439011';
      mockCameraModel.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: validObjectId,
          camera_code: 'CAM-01',
          stream_source_type: 'RTSP',
          url_rtsp: 'rtsp://admin:RealSecret@192.168.1.20:554/live',
          url_rtsp_masked: 'rtsp://admin:***@192.168.1.20:554/live',
          status: 'STREAMING',
        }),
      });

      mockCameraModel.findByIdAndUpdate.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: validObjectId,
          camera_code: 'CAM-01',
          stream_source_type: 'RTSP',
          url_rtsp: 'rtsp://admin:RealSecret@192.168.1.20:554/live',
          url_rtsp_masked: 'rtsp://admin:***@192.168.1.20:554/live',
          status: 'STOPPED',
        }),
      });

      const result: any = await service.update(validObjectId, {
        name: 'Updated Gate',
        url_rtsp: 'rtsp://admin:***@192.168.1.20:554/live',
        ai_process_info: null,
        status: 'STOPPED',
      });

      const [, updatePayload] = mockCameraModel.findByIdAndUpdate.mock.calls[0];
      expect(updatePayload.$unset).toEqual({ ai_process_info: 1 });
      expect(updatePayload.$set.url_rtsp).toBeUndefined();
      expect(result.status).toBe('STOPPED');
    });
  });

  describe('Business Rule: AI start/stop/sync & safe delete()', () => {
    it('Rule 7: Should start AI via real upstream, store PID, and mark ERROR if AI fails', async () => {
      const id = '507f1f77bcf86cd799439011';
      mockCameraModel.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: id,
          camera_code: 'CAM-01',
          location_id: 'L1',
          stream_source_type: 'RTSP',
          url_rtsp: 'rtsp://admin:pw@192.168.1.10:554/live',
          status: 'READY',
        }),
      });
      mockCameraModel.findByIdAndUpdate.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: id,
          camera_code: 'CAM-01',
          status: 'STREAMING',
          ai_process_info: { process_id: 43210, started_at: new Date().toISOString() },
          url_rtsp: 'rtsp://admin:pw@192.168.1.10:554/live',
        }),
      });

      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ status_code: 200, process_id: 43210 }),
      } as any);

      const started = await service.startAi(id);
      expect(started.status).toBe('STREAMING');
      expect(started.ai_process_info?.process_id).toBe(43210);

      // Upstream error sets camera ERROR and throws BadGatewayException
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 504,
        text: async () => JSON.stringify({ message: 'Quá thời gian chờ camera' }),
      } as any);

      await expect(service.startAi(id)).rejects.toThrow(BadGatewayException);
      expect(mockCameraModel.findByIdAndUpdate).toHaveBeenCalledWith(
        id,
        expect.objectContaining({
          $set: expect.objectContaining({ status: 'ERROR' }),
          $unset: { ai_process_info: 1 },
        }),
      );
    });

    it('Rule 8: Should stop running AI and enforce zone policy on remove()', async () => {
      const id = '507f1f77bcf86cd799439011';
      mockCameraModel.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: id,
          camera_code: 'CAM-01',
          stream_source_type: 'RTSP',
          url_rtsp: 'rtsp://admin:pw@192.168.1.10:554/live',
          ai_process_info: { process_id: 9999 },
        }),
      });

      // Has linked zones -> block policy must throw ConflictException (no silent zone wipe)
      mockZoneModel.find.mockReturnValue({
        lean: jest.fn().mockResolvedValue([{ _id: 'z1', name: 'Zone A', camera_id: 'CAM-01' }]),
      });

      await expect(service.remove(id)).rejects.toThrow(ConflictException);

      // With zonePolicy=deactivate, stops AI upstream first, deactivates zones, and deletes camera
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ stopped: true }),
      } as any);
      mockZoneModel.updateMany.mockResolvedValue({ modifiedCount: 1 });
      mockCameraModel.findByIdAndDelete.mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: id, camera_code: 'CAM-01' }),
      });

      const result = await service.remove(id, { zonePolicy: 'deactivate' });
      expect(globalThis.fetch).toHaveBeenCalledWith(
        'http://ai-tracking:8000/api/v1/tracking/stopped',
        expect.any(Object),
      );
      expect(mockZoneModel.updateMany).toHaveBeenCalledWith(
        expect.any(Object),
        { $set: { is_active: false } },
      );
      expect(result).toEqual({
        deleted: true,
        camera_code: 'CAM-01',
        ai_stopped: true,
        zone_policy: 'deactivate',
        affected_zones_count: 1,
      });

      // Explicit zonePolicy=delete removes linked zones intentionally
      mockZoneModel.deleteMany.mockResolvedValue({ deletedCount: 2 });
      const deletedRes = await service.remove(id, { zonePolicy: 'delete' });
      expect(mockZoneModel.deleteMany).toHaveBeenCalled();
      expect(deletedRes).toEqual({
        deleted: true,
        camera_code: 'CAM-01',
        ai_stopped: true,
        zone_policy: 'delete',
        affected_zones_count: 2,
      });
    });

    it('Rule 9: Should support repeated AI start/stop toggles and syncAiStatus() across concurrent cameras', async () => {
      const id = '507f1f77bcf86cd799439011';
      mockCameraModel.findById.mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          _id: id,
          camera_code: 'CAM-01',
          location_id: 'L1',
          stream_source_type: 'RTSP',
          url_rtsp: 'rtsp://admin:pw@192.168.1.10:554/live',
          status: 'READY',
        }),
      });

      // Cycle 1: start -> stop -> start -> stop
      for (const pid of [1001, 1002]) {
        globalThis.fetch = jest.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ status_code: 200, process_id: pid }),
        } as any);
        // Call 1 sets STARTING, Call 2 sets STREAMING + process_id
        mockCameraModel.findByIdAndUpdate
          .mockResolvedValueOnce({})
          .mockReturnValueOnce({
            lean: jest.fn().mockResolvedValue({
              _id: id,
              camera_code: 'CAM-01',
              status: 'STREAMING',
              ai_process_info: { process_id: pid },
              url_rtsp: 'rtsp://admin:pw@192.168.1.10:554/live',
            }),
          });
        const started = await service.startAi(id);
        expect(started.ai_process_info?.process_id).toBe(pid);

        globalThis.fetch = jest.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ stopped: true }),
        } as any);
        mockCameraModel.findByIdAndUpdate.mockReturnValueOnce({
          lean: jest.fn().mockResolvedValue({
            _id: id,
            camera_code: 'CAM-01',
            status: 'STOPPED',
            url_rtsp: 'rtsp://admin:pw@192.168.1.10:554/live',
          }),
        });
        const stopped = await service.stopAi(id);
        expect(mockCameraModel.findByIdAndUpdate).toHaveBeenLastCalledWith(
          id,
          expect.objectContaining({
            $set: { status: 'STOPPED' },
            $unset: { ai_process_info: 1, last_error_message: 1 },
          }),
          { new: true },
        );
        expect(stopped.status).toBe('STOPPED');
        expect(stopped.ai_process_info).toBeUndefined();
      }

      // syncAiStatus() reconciles stale DB PIDs and missing running PIDs across multiple cameras
      globalThis.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          active_streams: 1,
          streams: [
            {
              camera_id: 'CAM-02',
              process_id: 7788,
              is_running: true,
              started_at: '2026-11-24T00:00:00.000Z',
            },
          ],
        }),
      } as any);

      mockCameraModel.find.mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            _id: '507f1f77bcf86cd799439011',
            camera_code: 'CAM-01',
            status: 'STREAMING',
            ai_process_info: { process_id: 1002 },
          },
          {
            _id: '507f1f77bcf86cd799439012',
            camera_code: 'CAM-02',
            status: 'READY',
          },
        ]),
      });
      mockCameraModel.findByIdAndUpdate.mockResolvedValue({});

      const syncRes = await service.syncAiStatus();
      expect(syncRes).toEqual({
        synced: true,
        ai_reachable: true,
        active_ai_count: 1,
        updated_count: 2,
      });
    });
  });
});
