import { createAsyncThunk } from '@reduxjs/toolkit';
import {
  CameraQueryParams,
  CreateCameraPayload,
  UpdateCameraPayload,
  ZoneDeletePolicy,
} from '@/types/camera.types';
import * as cameraService from '@/services/cameraService';

function extractErrorMessage(error: any, fallback: string): string {
  const msg = error?.response?.data?.message || error?.message;
  return typeof msg === 'string' && msg.trim() ? msg : fallback;
}

export const fetchCameras = createAsyncThunk(
  'cameras/fetchCameras',
  async (params: CameraQueryParams | undefined, { rejectWithValue }) => {
    try {
      const response = await cameraService.fetchCameras(params);
      return response;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể tải danh sách camera từ máy chủ'),
      );
    }
  },
);

export const fetchCameraById = createAsyncThunk(
  'cameras/fetchCameraById',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await cameraService.fetchCameraById(id);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể tải thông tin chi tiết camera'),
      );
    }
  },
);

export const createCamera = createAsyncThunk(
  'cameras/createCamera',
  async (payload: CreateCameraPayload, { rejectWithValue }) => {
    try {
      const response = await cameraService.createCamera(payload);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể đăng ký camera mới'),
      );
    }
  },
);

export const updateCamera = createAsyncThunk(
  'cameras/updateCamera',
  async (
    { id, payload }: { id: string; payload: UpdateCameraPayload },
    { rejectWithValue },
  ) => {
    try {
      const response = await cameraService.updateCamera(id, payload);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể cập nhật thông tin camera'),
      );
    }
  },
);

export type DeleteCameraArg =
  | string
  | { id: string; zonePolicy?: ZoneDeletePolicy; force?: boolean };

export const deleteCamera = createAsyncThunk(
  'cameras/deleteCamera',
  async (arg: DeleteCameraArg, { rejectWithValue }) => {
    const id = typeof arg === 'string' ? arg : arg.id;
    const options = typeof arg === 'string' ? undefined : { zonePolicy: arg.zonePolicy, force: arg.force };
    try {
      await cameraService.deleteCamera(id, options);
      return id;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể xóa camera trên máy chủ'),
      );
    }
  },
);

export const startCameraAi = createAsyncThunk(
  'cameras/startAi',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await cameraService.startCameraAi(id);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể khởi chạy tiến trình AI cho camera'),
      );
    }
  },
);

export const stopCameraAi = createAsyncThunk(
  'cameras/stopAi',
  async (
    arg: string | { id: string; force?: boolean },
    { rejectWithValue },
  ) => {
    const id = typeof arg === 'string' ? arg : arg.id;
    const force = typeof arg === 'string' ? false : Boolean(arg.force);
    try {
      const response = await cameraService.stopCameraAi(id, force);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể dừng tiến trình AI cho camera'),
      );
    }
  },
);

export const testExistingCameraConnection = createAsyncThunk(
  'cameras/testExistingConnection',
  async (
    {
      id,
      saveSnapshot = true,
      timeoutSec,
    }: { id: string; saveSnapshot?: boolean; timeoutSec?: number },
    { rejectWithValue },
  ) => {
    try {
      const response = await cameraService.testExistingCameraConnection(id, {
        saveSnapshot,
        timeoutSec,
      });
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể kiểm tra kết nối camera'),
      );
    }
  },
);

export const syncAllCamerasAiStatus = createAsyncThunk(
  'cameras/syncAiStatus',
  async (_, { rejectWithValue }) => {
    try {
      const response = await cameraService.syncAllCamerasAiStatus();
      return response.data;
    } catch (error: any) {
      return rejectWithValue(
        extractErrorMessage(error, 'Không thể đồng bộ trạng thái với AI Service'),
      );
    }
  },
);
