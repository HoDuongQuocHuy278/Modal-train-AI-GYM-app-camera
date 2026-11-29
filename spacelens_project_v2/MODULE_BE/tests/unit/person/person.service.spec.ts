import { PersonService } from '../../../src/modules/person/person.service';

describe('PersonService Deduplication & Real Dwell Accounting Tests', () => {
  let service: PersonService;
  let mockPersonModel: any;

  beforeEach(() => {
    mockPersonModel = jest.fn();
    mockPersonModel.findOne = jest.fn();
    mockPersonModel.find = jest.fn();
    service = new PersonService(mockPersonModel as any);
  });

  it('Should compute dwell increment from real elapsed seconds and not duplicate zone timeline events', async () => {
    const fiveSecondsAgo = new Date(Date.now() - 5000);
    const saveMock = jest.fn().mockImplementation(async function (this: any) {
      return this;
    });

    const existingDoc: any = {
      person_id: 'PERSON-007',
      camera_id: 'CAM-01',
      current_zone: 'Khu tạ tự do A',
      last_seen_at: fiveSecondsAgo,
      total_dwell_seconds: 10,
      is_present: true,
      timeline: [{ event: 'ENTRY', zone_name: 'Khu tạ tự do A' }],
      save: saveMock,
    };

    mockPersonModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue(existingDoc),
    });

    const res: any = await service.upsertDetection({
      person_id: 'PERSON-007',
      camera_id: 'CAM-01',
      current_zone: 'Khu tạ tự do A',
      confidence: 94,
    });

    expect(res.total_dwell_seconds).toBeGreaterThanOrEqual(14);
    expect(res.total_dwell_seconds).toBeLessThanOrEqual(16);
    // Unchanged zone should not spam duplicate transition timeline records
    expect(res.timeline).toHaveLength(1);
  });

  it('Should recover gracefully from Mongo duplicate key (11000) during concurrent upsert', async () => {
    const winnerSave = jest.fn().mockImplementation(async function (this: any) {
      return this;
    });
    const raceWinner: any = {
      person_id: 'PERSON-999',
      camera_id: 'CAM-01',
      current_zone: 'Chưa xác định',
      last_seen_at: new Date(),
      total_dwell_seconds: 0,
      timeline: [],
      save: winnerSave,
    };

    mockPersonModel.findOne
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(null) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(raceWinner) });

    const duplicateErr: any = new Error('E11000 duplicate key');
    duplicateErr.code = 11000;
    const ctorMock: any = jest.fn().mockImplementation((doc) => ({
      ...doc,
      save: jest.fn().mockRejectedValue(duplicateErr),
    }));
    ctorMock.findOne = mockPersonModel.findOne;
    (service as any).personModel = ctorMock;

    const result: any = await service.upsertDetection({
      person_id: 'PERSON-999',
      camera_id: 'CAM-01',
      current_zone: 'Khu Cardio',
    });

    expect(winnerSave).toHaveBeenCalled();
    expect(result.person_id).toBe('PERSON-999');
    expect(result.current_zone).toBe('Khu Cardio');
  });
});
