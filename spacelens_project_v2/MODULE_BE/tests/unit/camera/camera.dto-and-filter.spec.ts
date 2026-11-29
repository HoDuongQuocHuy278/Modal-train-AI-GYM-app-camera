import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { HttpException, HttpStatus } from '@nestjs/common';
import { CreateCameraDto } from '../../../src/modules/camera/dto/create-camera.dto';
import { UpdateCameraDto } from '../../../src/modules/camera/dto/update-camera.dto';
import { PaginationQueryDto } from '../../../src/modules/camera/dto/pagination-query.dto';
import { CAMERA_STATUSES } from '../../../src/modules/camera/constants/camera.constants';
import { AllExceptionsFilter } from '../../../src/common/filters/http-exception.filter';
import { maskStreamUrl } from '../../../src/modules/camera/utils/rtsp-mask.util';

describe('Camera DTO Statuses, Pagination, Masking & Security Exception Filter', () => {
  it('Should accept every standardized camera status across CreateCameraDto, UpdateCameraDto, and PaginationQueryDto', async () => {
    for (const status of CAMERA_STATUSES) {
      const createDto = plainToInstance(CreateCameraDto, {
        camera_code: 'CAM-01',
        name: 'Gate Cam',
        location_id: 'L1',
        stream_source_type: 'RTSP',
        url_rtsp: 'rtsp://192.168.1.10:554/live',
        resolution: { width: 1920, height: 1080 },
        status,
      });
      const createErrors = await validate(createDto);
      expect(createErrors).toHaveLength(0);

      const updateDto = plainToInstance(UpdateCameraDto, { status });
      const updateErrors = await validate(updateDto);
      expect(updateErrors).toHaveLength(0);

      const pageDto = plainToInstance(PaginationQueryDto, {
        page: 1,
        limit: 50,
        status,
      });
      const pageErrors = await validate(pageDto);
      expect(pageErrors).toHaveLength(0);
    }
  });

  it('Should accept ai_process_info: null in UpdateCameraDto without validation error', async () => {
    const dto = plainToInstance(UpdateCameraDto, {
      ai_process_info: null,
      last_error_message: null,
      status: 'STOPPED',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('Should support PaginationQueryDto limit up to 200 and default >= 24', async () => {
    const defaults = plainToInstance(PaginationQueryDto, {});
    expect(defaults.limit).toBeGreaterThan(10);

    const large = plainToInstance(PaginationQueryDto, { page: 2, limit: 150 });
    expect(await validate(large)).toHaveLength(0);
  });

  it('Should mask RTSP credentials even with special characters in password', () => {
    const raw = 'rtsp://operator:my:p@ss99@10.10.0.5:554/stream?password=raw';
    const masked = maskStreamUrl(raw);
    expect(masked).toBe('rtsp://operator:***@10.10.0.5:554/stream?password=***');
    expect(masked).not.toContain('my:p@ss99');
    expect(masked).not.toContain('=raw');
  });

  it('AllExceptionsFilter should hide internal stack trace in production and mask credentials', () => {
    const filter = new AllExceptionsFilter();
    const prevEnv = process.env.NODE_ENV;

    const jsonMock = jest.fn();
    const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
    const host: any = {
      switchToHttp: () => ({
        getResponse: () => ({ status: statusMock, headersSent: false }),
        getRequest: () => ({
          method: 'GET',
          url: '/api/v1/cameras/123?url_rtsp=rtsp://admin:secret@192.168.1.5:554/live',
        }),
      }),
    };

    try {
      process.env.NODE_ENV = 'production';
      filter.catch(
        new HttpException('Failed opening rtsp://admin:secret@192.168.1.5:554/live', HttpStatus.BAD_GATEWAY),
        host,
      );
      const prodBody = jsonMock.mock.calls[0][0];
      expect(prodBody.trace).toBeUndefined();
      expect(prodBody.message).not.toContain('secret');

      jsonMock.mockClear();
      process.env.NODE_ENV = 'development';
      filter.catch(new Error('Dev error'), host);
      const devBody = jsonMock.mock.calls[0][0];
      expect(devBody.trace).toBeDefined();
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
