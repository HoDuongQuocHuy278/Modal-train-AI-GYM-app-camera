import { describe, it, expect } from 'vitest';
import {
  cameraSlice,
  optimisticAddCamera,
  optimisticUpdateCamera,
  optimisticDeleteCamera,
  setSelectedCamera,
  clearCameraError,
  CameraState,
} from '../../store/slices/cameraSlice';
import {
  fetchCameras,
  createCamera,
  startCameraAi,
  stopCameraAi,
  testExistingCameraConnection,
} from '../../store/thunks/camera.thunk';
import { Camera } from '../../types/camera.types';

describe('Frontend Redux: cameraSlice Business Logic & Sync Tests', () => {
  const mockCamera1: Camera = {
    _id: 'cam-1',
    name: 'Gate Entrance 1',
    camera_code: 'CAM_GATE_01',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.10:554/live',
    codec: 'H264',
    orientation: 'WALL',
    status: 'STREAMING',
    is_active: true,
    location_id: 'Zone A',
    resolution: { width: 1920, height: 1080 },
    fps: 30,
    created_at: '2026-09-11T00:00:00.000Z',
    updated_at: '2026-09-11T00:00:00.000Z',
  };

  const mockCamera2: Camera = {
    _id: 'cam-2',
    name: 'Parking Lot B',
    camera_code: 'CAM_PARK_02',
    stream_source_type: 'RTSP',
    url_rtsp: 'rtsp://192.168.1.11:554/live',
    codec: 'H264',
    orientation: 'CEILING',
    status: 'INACTIVE',
    is_active: false,
    location_id: 'Zone B',
    resolution: { width: 3840, height: 2160 },
    fps: 60,
    created_at: '2026-09-11T00:00:00.000Z',
    updated_at: '2026-09-11T00:00:00.000Z',
  };

  it('Rule 1: Should return correct initial state', () => {
    const state = cameraSlice.reducer(undefined, { type: '@@INIT' });
    expect(state).toEqual({
      items: [],
      selectedCamera: null,
      loading: false,
      mutating: false,
      error: null,
      meta: null,
    });
  });

  it('Rule 2 (Optimistic Add): Should insert new camera at the beginning of the list', () => {
    const prevState: CameraState = {
      items: [mockCamera2],
      selectedCamera: null,
      loading: false,
      mutating: false,
      error: null,
      meta: null,
    };

    const nextState = cameraSlice.reducer(prevState, optimisticAddCamera(mockCamera1));
    expect(nextState.items.length).toBe(2);
    expect(nextState.items[0]).toEqual(mockCamera1);
  });

  it('Rule 3 (Optimistic Update): Should update existing camera matching _id', () => {
    const prevState: CameraState = {
      items: [mockCamera1, mockCamera2],
      selectedCamera: mockCamera1,
      loading: false,
      mutating: false,
      error: null,
      meta: null,
    };

    const updatedCamera1: Camera = {
      ...mockCamera1,
      name: 'Gate Entrance 1 - Renovated',
      status: 'READY',
    };

    const nextState = cameraSlice.reducer(prevState, optimisticUpdateCamera(updatedCamera1));
    expect(nextState.items[0].name).toBe('Gate Entrance 1 - Renovated');
    expect(nextState.items[0].status).toBe('READY');
    expect(nextState.selectedCamera?.name).toBe('Gate Entrance 1 - Renovated');
  });

  it('Rule 4 (Optimistic Delete): Should remove camera from items and clear selectedCamera if matching', () => {
    const prevState: CameraState = {
      items: [mockCamera1, mockCamera2],
      selectedCamera: mockCamera1,
      loading: false,
      mutating: false,
      error: null,
      meta: null,
    };

    const nextState = cameraSlice.reducer(prevState, optimisticDeleteCamera('cam-1'));
    expect(nextState.items.length).toBe(1);
    expect(nextState.items.find((c) => c._id === 'cam-1')).toBeUndefined();
    expect(nextState.selectedCamera).toBeNull();
  });

  it('Rule 5 (Error State): Should clear error message when clearCameraError dispatched', () => {
    const prevState: CameraState = {
      items: [],
      selectedCamera: null,
      loading: false,
      mutating: false,
      error: 'Network request failed',
      meta: null,
    };

    const nextState = cameraSlice.reducer(prevState, clearCameraError());
    expect(nextState.error).toBeNull();
  });

  it('Rule 6 (Selection): Should set selected camera correctly', () => {
    const prevState: CameraState = {
      items: [mockCamera1],
      selectedCamera: null,
      loading: false,
      mutating: false,
      error: null,
      meta: null,
    };

    const nextState = cameraSlice.reducer(prevState, setSelectedCamera(mockCamera1));
    expect(nextState.selectedCamera).toEqual(mockCamera1);
  });

  it('Rule 7 (Temp ID Dedup): Replacing temp_ optimistic item with server _id must NOT create duplicate camera', () => {
    const tempCam: Camera = {
      ...mockCamera1,
      _id: 'temp_1700000000000',
      camera_code: 'CAM-NEW-01',
    };
    const serverCam: Camera = {
      ...mockCamera1,
      _id: '507f1f77bcf86cd799439099',
      camera_code: 'CAM-NEW-01',
    };

    const prevState: CameraState = {
      items: [tempCam, mockCamera2],
      selectedCamera: null,
      loading: false,
      mutating: false,
      error: null,
      meta: { page: 1, limit: 24, totalItems: 1, totalPages: 1, hasNext: false, hasPrev: false },
    };

    const fulfilledAction = createCamera.fulfilled(serverCam, 'req-1', {
      camera_code: 'CAM-NEW-01',
      name: serverCam.name,
      location_id: serverCam.location_id,
      stream_source_type: 'RTSP',
      url_rtsp: serverCam.url_rtsp,
      resolution: serverCam.resolution,
    });

    const nextState = cameraSlice.reducer(prevState, fulfilledAction);
    expect(nextState.items.length).toBe(2);
    expect(nextState.items.filter((c) => c.camera_code === 'CAM-NEW-01').length).toBe(1);
    expect(nextState.items[0]._id).toBe('507f1f77bcf86cd799439099');
    expect(nextState.meta?.totalItems).toBe(2);
  });

  it('Rule 8 (Create Reject Rollback): Rejected create removes optimistic temp_ camera and records error', () => {
    const tempCam: Camera = {
      ...mockCamera1,
      _id: 'temp_1700000000123',
      camera_code: 'CAM-DUP',
    };
    const prevState: CameraState = {
      items: [tempCam, mockCamera2],
      selectedCamera: null,
      loading: false,
      mutating: true,
      error: null,
      meta: null,
    };

    const rejectedAction = createCamera.rejected(
      new Error('Rejected'),
      'req-2',
      {
        camera_code: 'CAM-DUP',
        name: 'Dup',
        location_id: 'L1',
        stream_source_type: 'RTSP',
        url_rtsp: 'rtsp://192.168.1.1/live',
        resolution: { width: 1920, height: 1080 },
      },
      'Mã camera đã tồn tại',
    );

    const nextState = cameraSlice.reducer(prevState, rejectedAction);
    expect(nextState.items.length).toBe(1);
    expect(nextState.items.find((c) => c._id.startsWith('temp_'))).toBeUndefined();
    expect(nextState.error).toBe('Mã camera đã tồn tại');
  });

  it('Rule 9 (AI Start/Stop Sync & Connection Probe): Syncs server camera status and clears ai_process_info cleanly', () => {
    const camReady: Camera = { ...mockCamera1, status: 'READY', ai_process_info: undefined };
    const camStreaming: Camera = {
      ...mockCamera1,
      status: 'STREAMING',
      ai_process_info: { process_id: 24680, started_at: '2026-11-24T00:00:00.000Z' },
    };
    const camStopped: Camera = { ...mockCamera1, status: 'STOPPED', ai_process_info: undefined };

    let state: CameraState = {
      items: [camReady],
      selectedCamera: camReady,
      loading: false,
      mutating: false,
      error: null,
      meta: null,
    };

    state = cameraSlice.reducer(state, startCameraAi.fulfilled(camStreaming, 'req-ai-start', 'cam-1'));
    expect(state.items[0].status).toBe('STREAMING');
    expect(state.items[0].ai_process_info?.process_id).toBe(24680);
    expect(state.selectedCamera?.ai_process_info?.process_id).toBe(24680);

    state = cameraSlice.reducer(state, stopCameraAi.fulfilled(camStopped, 'req-ai-stop', 'cam-1'));
    expect(state.items[0].status).toBe('STOPPED');
    expect(state.items[0].ai_process_info).toBeUndefined();
    expect(state.selectedCamera?.status).toBe('STOPPED');

    const camProbed: Camera = { ...camStopped, status: 'ERROR', last_error_message: 'Timeout' };
    state = cameraSlice.reducer(
      state,
      testExistingCameraConnection.fulfilled(
        {
          probe: { ok: false, message: 'Timeout' },
          camera: camProbed,
        },
        'req-probe',
        { id: 'cam-1' },
      ),
    );
    expect(state.items[0].status).toBe('ERROR');
    expect(state.items[0].last_error_message).toBe('Timeout');
  });

  it('Rule 10 (Pagination >10 Cameras): Stores full list and server pagination metadata accurately', () => {
    const batch = Array.from({ length: 15 }, (_, i) => ({
      ...mockCamera1,
      _id: `cam-${i + 1}`,
      camera_code: `CAM-${i + 1}`,
    }));

    const nextState = cameraSlice.reducer(
      undefined,
      fetchCameras.fulfilled(
        {
          success: true,
          statusCode: 200,
          message: 'ok',
          data: batch,
          meta: {
            page: 1,
            limit: 15,
            totalItems: 30,
            totalPages: 2,
            hasNext: true,
            hasPrev: false,
          },
          timestamp: '2026-11-24T00:00:00.000Z',
        },
        'req-fetch',
        { page: 1, limit: 15 },
      ),
    );

    expect(nextState.items.length).toBe(15);
    expect(nextState.meta?.totalItems).toBe(30);
    expect(nextState.meta?.totalPages).toBe(2);
    expect(nextState.meta?.hasNext).toBe(true);
  });
});
