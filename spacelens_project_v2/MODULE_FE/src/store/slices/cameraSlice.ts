import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { Camera } from '@/types/camera.types';
import { PaginationMeta } from '@/types/api.types';
import {
  fetchCameras,
  fetchCameraById,
  createCamera,
  updateCamera,
  deleteCamera,
  startCameraAi,
  stopCameraAi,
  testExistingCameraConnection,
} from '../thunks/camera.thunk';

export interface CameraState {
  items: Camera[];
  selectedCamera: Camera | null;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  meta: PaginationMeta | null;
}

const initialState: CameraState = {
  items: [],
  selectedCamera: null,
  loading: false,
  mutating: false,
  error: null,
  meta: null,
};

function upsertCameraInList(state: CameraState, camera: Camera) {
  const index = state.items.findIndex((c) => c._id === camera._id);
  if (index !== -1) {
    state.items[index] = camera;
  } else {
    state.items.unshift(camera);
  }
  if (state.selectedCamera?._id === camera._id) {
    state.selectedCamera = camera;
  }
}

export const cameraSlice = createSlice({
  name: 'camera',
  initialState,
  reducers: {
    optimisticAddCamera: (state, action: PayloadAction<Camera>) => {
      state.items.unshift(action.payload);
    },
    optimisticUpdateCamera: (state, action: PayloadAction<Camera>) => {
      const index = state.items.findIndex((c) => c._id === action.payload._id);
      if (index !== -1) state.items[index] = action.payload;
      if (state.selectedCamera?._id === action.payload._id) {
        state.selectedCamera = action.payload;
      }
    },
    optimisticDeleteCamera: (state, action: PayloadAction<string>) => {
      state.items = state.items.filter((c) => c._id !== action.payload);
      if (state.selectedCamera?._id === action.payload) {
        state.selectedCamera = null;
      }
    },
    setSelectedCamera: (state, action: PayloadAction<Camera | null>) => {
      state.selectedCamera = action.payload;
    },
    clearCameraError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // 1. Fetch Cameras
      .addCase(fetchCameras.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCameras.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.data ?? [];
        const meta = action.payload.meta;
        state.meta = meta && 'totalItems' in meta ? (meta as PaginationMeta) : null;
      })
      .addCase(fetchCameras.rejected, (state, action) => {
        state.loading = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể tải danh sách camera';
      })

      // 2. Fetch Camera By ID
      .addCase(fetchCameraById.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCameraById.fulfilled, (state, action) => {
        state.loading = false;
        state.selectedCamera = action.payload;
      })
      .addCase(fetchCameraById.rejected, (state, action) => {
        state.loading = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể tải chi tiết camera';
      })

      // 3. Create Camera (deduplicates any temporary optimistic item safely)
      .addCase(createCamera.pending, (state) => {
        state.mutating = true;
        state.error = null;
      })
      .addCase(createCamera.fulfilled, (state, action) => {
        state.mutating = false;
        const created = action.payload;
        const normalizedCode = created.camera_code?.toUpperCase();

        const existingById = state.items.findIndex((c) => c._id === created._id);
        const existingTempIdx = state.items.findIndex(
          (c) =>
            c._id.startsWith('temp_') &&
            c.camera_code?.toUpperCase() === normalizedCode,
        );

        if (existingById !== -1) {
          state.items[existingById] = created;
          if (existingTempIdx !== -1 && existingTempIdx !== existingById) {
            state.items = state.items.filter(
              (c, i) => !(i === existingTempIdx && c._id.startsWith('temp_')),
            );
          }
        } else if (existingTempIdx !== -1) {
          state.items[existingTempIdx] = created;
        } else {
          state.items.unshift(created);
        }

        if (state.meta) {
          state.meta.totalItems += 1;
        }
      })
      .addCase(createCamera.rejected, (state, action) => {
        state.mutating = false;
        const submittedCode = action.meta?.arg?.camera_code?.toUpperCase();
        if (submittedCode) {
          state.items = state.items.filter(
            (c) =>
              !(c._id.startsWith('temp_') && c.camera_code?.toUpperCase() === submittedCode),
          );
        }
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể đăng ký camera mới';
      })

      // 4. Update Camera
      .addCase(updateCamera.pending, (state) => {
        state.mutating = true;
        state.error = null;
      })
      .addCase(updateCamera.fulfilled, (state, action) => {
        state.mutating = false;
        upsertCameraInList(state, action.payload);
      })
      .addCase(updateCamera.rejected, (state, action) => {
        state.mutating = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể cập nhật camera';
      })

      // 5. Delete Camera
      .addCase(deleteCamera.pending, (state) => {
        state.mutating = true;
        state.error = null;
      })
      .addCase(deleteCamera.fulfilled, (state, action) => {
        state.mutating = false;
        state.items = state.items.filter((c) => c._id !== action.payload);
        if (state.selectedCamera?._id === action.payload) {
          state.selectedCamera = null;
        }
        if (state.meta && state.meta.totalItems > 0) {
          state.meta.totalItems -= 1;
        }
      })
      .addCase(deleteCamera.rejected, (state, action) => {
        state.mutating = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể xóa camera';
      })

      // 6. Start AI Tracking (sync with server-verified camera & PID)
      .addCase(startCameraAi.pending, (state) => {
        state.mutating = true;
        state.error = null;
      })
      .addCase(startCameraAi.fulfilled, (state, action) => {
        state.mutating = false;
        upsertCameraInList(state, action.payload);
      })
      .addCase(startCameraAi.rejected, (state, action) => {
        state.mutating = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể bật AI cho camera';
      })

      // 7. Stop AI Tracking (clears ai_process_info from server response)
      .addCase(stopCameraAi.pending, (state) => {
        state.mutating = true;
        state.error = null;
      })
      .addCase(stopCameraAi.fulfilled, (state, action) => {
        state.mutating = false;
        upsertCameraInList(state, action.payload);
      })
      .addCase(stopCameraAi.rejected, (state, action) => {
        state.mutating = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể tắt AI cho camera';
      })

      // 8. Test existing camera connection
      .addCase(testExistingCameraConnection.pending, (state) => {
        state.mutating = true;
        state.error = null;
      })
      .addCase(testExistingCameraConnection.fulfilled, (state, action) => {
        state.mutating = false;
        if (action.payload?.camera) {
          upsertCameraInList(state, action.payload.camera);
        }
      })
      .addCase(testExistingCameraConnection.rejected, (state, action) => {
        state.mutating = false;
        state.error =
          (action.payload as string) ||
          action.error.message ||
          'Không thể kiểm tra kết nối camera';
      });
  },
});

export const {
  optimisticAddCamera,
  optimisticUpdateCamera,
  optimisticDeleteCamera,
  setSelectedCamera,
  clearCameraError,
} = cameraSlice.actions;

export default cameraSlice.reducer;
