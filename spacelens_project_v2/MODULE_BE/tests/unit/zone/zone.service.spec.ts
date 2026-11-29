import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ZoneService } from '../../../src/modules/zone/zone.service';
import {
  CreateZoneDto,
  SaveBatchZonesDto,
} from '../../../src/modules/zone/dto/create-zone.dto';

describe('ZoneService & Zone DTO Synchronization Tests', () => {
  let service: ZoneService;
  let mockZoneModel: any;

  beforeEach(() => {
    mockZoneModel = {
      find: jest.fn(),
      findById: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      findByIdAndDelete: jest.fn(),
      deleteMany: jest.fn().mockResolvedValue({ deletedCount: 0 }),
      insertMany: jest.fn().mockResolvedValue([]),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };
    service = new ZoneService(mockZoneModel as any);
  });

  it('Should validate independent Zone attributes and reject invalid geometry or thresholds', async () => {
    const validBatch = plainToInstance(SaveBatchZonesDto, {
      camera_id: 'CAM-01',
      zones: [
        {
          name: 'Khu tạ A',
          points: [
            [0.1, 0.1],
            [0.4, 0.1],
            [0.4, 0.5],
          ],
          activity_group: 'Tạ & sức mạnh',
          zone_capacity: 45,
          zone_threshold: 80,
          dwell_threshold_min: 30,
        },
      ],
    });
    expect(await validate(validBatch)).toHaveLength(0);

    const badDto = plainToInstance(CreateZoneDto, {
      name: 'Vùng lỗi',
      camera_id: 'CAM-01',
      points: [[0.1, 0.1]], // less than 3 vertices
      zone_capacity: 0,
      zone_threshold: 120,
      dwell_threshold_min: 0,
    });
    const errors = await validate(badDto);
    expect(errors.length).toBeGreaterThanOrEqual(4);
  });

  it('Should save multiple Zones with independent attributes and reload them faithfully', async () => {
    const inputZones = [
      {
        name: 'Vùng Tạ tự do',
        type: 'POLYGON' as const,
        points: [
          [0.1, 0.1],
          [0.4, 0.1],
          [0.4, 0.6],
          [0.1, 0.6],
        ],
        activity_group: 'Tạ & sức mạnh',
        zone_capacity: 25,
        zone_threshold: 75,
        dwell_threshold_min: 20,
      },
      {
        name: 'Vùng Cardio',
        type: 'RECTANGLE' as const,
        points: [
          [0.5, 0.2],
          [0.9, 0.2],
          [0.9, 0.8],
          [0.5, 0.8],
        ],
        activity_group: 'Tim mạch',
        zone_capacity: 60,
        zone_threshold: 90,
        dwell_threshold_min: 15,
      },
    ];

    const savedRows = inputZones.map((z, idx) => ({
      _id: `507f1f77bcf86cd79943902${idx}`,
      camera_id: 'CAM-01',
      is_active: true,
      ...z,
    }));

    mockZoneModel.find.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(savedRows),
      }),
    });

    const result = await service.saveBatch({
      camera_id: 'CAM-01',
      zones: inputZones as any,
    });

    expect(mockZoneModel.insertMany).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Vùng Tạ tự do',
          activity_group: 'Tạ & sức mạnh',
          zone_capacity: 25,
          zone_threshold: 75,
          dwell_threshold_min: 20,
        }),
        expect.objectContaining({
          name: 'Vùng Cardio',
          activity_group: 'Tim mạch',
          zone_capacity: 60,
          zone_threshold: 90,
          dwell_threshold_min: 15,
        }),
      ]),
    );
    expect(result).toHaveLength(2);
    expect(result[0].zone_capacity).toBe(25);
    expect(result[1].zone_capacity).toBe(60);
    expect(result[1].activity_group).toBe('Tim mạch');
  });

  it('Should keep legacy Zone documents backward compatible with safe defaults and support backfill', async () => {
    const legacyDoc = {
      _id: '507f1f77bcf86cd799439099',
      name: 'Legacy Zone',
      camera_id: 'CAM-LEGACY',
      points: [
        [0.1, 0.1],
        [0.5, 0.1],
        [0.5, 0.5],
      ],
    };

    mockZoneModel.find.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue([legacyDoc]),
      }),
    });

    const zones = await service.findByCameraId('CAM-LEGACY');
    expect(zones[0]).toMatchObject({
      zone_id: '507f1f77bcf86cd799439099',
      activity_group: 'Tạ & sức mạnh',
      zone_capacity: 45,
      zone_threshold: 80,
      dwell_threshold_min: 45,
      is_active: true,
    });

    const migRes = await service.backfillMissingDefaults();
    expect(migRes).toEqual({ matchedCount: 1, modifiedCount: 1 });
    expect(mockZoneModel.updateOne).toHaveBeenCalledWith(
      { _id: '507f1f77bcf86cd799439099' },
      {
        $set: {
          activity_group: 'Tạ & sức mạnh',
          zone_capacity: 45,
          zone_threshold: 80,
          dwell_threshold_min: 45,
        },
      },
    );
  });
});
