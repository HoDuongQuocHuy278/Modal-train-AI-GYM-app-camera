import {
  Camera,
  CameraDependencies,
  CameraProbePayload,
  CameraProbeResult,
  CameraQueryParams,
  CreateCameraPayload,
  DeleteCameraResult,
  SyncAiStatusResult,
  UpdateCameraPayload,
  ZoneDeletePolicy,
} from '@/types/camera.types';
import { ApiResponse } from '@/types/api.types';
import { axiosInstance } from './index';

/**
 * CAMERA SERVICE: Toàn bộ HTTP request liên quan đến Camera & AI Worker thông qua Backend proxy
 */

export async function fetchCameras(
  params?: CameraQueryParams,
): Promise<ApiResponse<Camera[]>> {
  const response = await axiosInstance.get<ApiResponse<Camera[]>>('/cameras/all', {
    params: {
      page: params?.page ?? 1,
      limit: params?.limit ?? 24,
      ...(params?.search ? { search: params.search } : {}),
      ...(params?.status && params.status !== 'ALL' ? { status: params.status } : {}),
      ...(params?.location_id && params.location_id !== 'ALL'
        ? { location_id: params.location_id }
        : {}),
    },
  });
  return response.data;
}

export async function fetchAllCameras(
  params?: Omit<CameraQueryParams, 'page' | 'limit'>,
): Promise<Camera[]> {
  const firstPage = await fetchCameras({ ...params, page: 1, limit: 100 });
  const allItems: Camera[] = [...(firstPage.data ?? [])];
  const meta = firstPage.meta as any;
  const totalPages = Number(meta?.totalPages || 1);

  for (let page = 2; page <= totalPages; page++) {
    const nextPage = await fetchCameras({ ...params, page, limit: 100 });
    if (Array.isArray(nextPage.data)) {
      allItems.push(...nextPage.data);
    }
  }
  return allItems;
}

export async function fetchCameraById(id: string): Promise<ApiResponse<Camera>> {
  const response = await axiosInstance.get<ApiResponse<Camera>>(
    `/cameras/${encodeURIComponent(id)}`,
  );
  return response.data;
}

export async function createCamera(
  payload: CreateCameraPayload,
): Promise<ApiResponse<Camera>> {
  const response = await axiosInstance.post<ApiResponse<Camera>>('/cameras', payload);
  return response.data;
}

export async function updateCamera(
  id: string,
  payload: UpdateCameraPayload,
): Promise<ApiResponse<Camera>> {
  const response = await axiosInstance.patch<ApiResponse<Camera>>(
    `/cameras/${encodeURIComponent(id)}`,
    payload,
  );
  return response.data;
}

export async function getCameraDependencies(
  id: string,
): Promise<ApiResponse<CameraDependencies>> {
  const response = await axiosInstance.get<ApiResponse<CameraDependencies>>(
    `/cameras/${encodeURIComponent(id)}/dependencies`,
  );
  return response.data;
}

export async function deleteCamera(
  id: string,
  options?: { zonePolicy?: ZoneDeletePolicy; force?: boolean },
): Promise<ApiResponse<DeleteCameraResult>> {
  const response = await axiosInstance.delete<ApiResponse<DeleteCameraResult>>(
    `/cameras/${encodeURIComponent(id)}`,
    {
      params: {
        ...(options?.zonePolicy ? { zonePolicy: options.zonePolicy } : {}),
        ...(options?.force ? { force: true } : {}),
      },
      timeout: 20000,
    },
  );
  return response.data;
}

export async function testCameraConnection(
  payload: CameraProbePayload,
): Promise<ApiResponse<CameraProbeResult>> {
  const response = await axiosInstance.post<ApiResponse<CameraProbeResult>>(
    '/cameras/test-connection',
    payload,
    { timeout: 20000 },
  );
  return response.data;
}

export async function testExistingCameraConnection(
  id: string,
  options?: { saveSnapshot?: boolean; timeoutSec?: number },
): Promise<ApiResponse<{ probe: CameraProbeResult; camera: Camera }>> {
  const response = await axiosInstance.post<
    ApiResponse<{ probe: CameraProbeResult; camera: Camera }>
  >(
    `/cameras/${encodeURIComponent(id)}/test-connection`,
    options ?? { saveSnapshot: true },
    { timeout: 20000 },
  );
  return response.data;
}

export async function startCameraAi(id: string): Promise<ApiResponse<Camera>> {
  const response = await axiosInstance.post<ApiResponse<Camera>>(
    `/cameras/${encodeURIComponent(id)}/ai/start`,
    {},
    { timeout: 25000 },
  );
  return response.data;
}

export async function stopCameraAi(
  id: string,
  force = false,
): Promise<ApiResponse<Camera>> {
  const response = await axiosInstance.post<ApiResponse<Camera>>(
    `/cameras/${encodeURIComponent(id)}/ai/stop`,
    {},
    {
      params: force ? { force: true } : undefined,
      timeout: 20000,
    },
  );
  return response.data;
}

export async function syncAllCamerasAiStatus(): Promise<ApiResponse<SyncAiStatusResult>> {
  const response = await axiosInstance.post<ApiResponse<SyncAiStatusResult>>(
    '/cameras/sync-status',
    {},
    { timeout: 15000 },
  );
  return response.data;
}
