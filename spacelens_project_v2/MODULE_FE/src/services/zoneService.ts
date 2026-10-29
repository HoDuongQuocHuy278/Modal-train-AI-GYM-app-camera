import { Zone, LiveTrackingData } from '@/types/zone.types';
import { ApiResponse } from '@/types/api.types';
import { axiosInstance } from './index';
import { ENV_CONFIG } from '@/configs/env.config';

/**
 * ZONE SERVICE: Quản lý khu vực giám sát và dữ liệu thời gian thực
 */

// 1. Lấy danh sách vùng cấu hình theo Camera ID
export async function fetchZonesByCamera(cameraId?: string): Promise<Zone[]> {
  const response = await axiosInstance.get<ApiResponse<Zone[]>>('/zones', {
    params: cameraId ? { camera_id: cameraId } : undefined,
  });
  return response.data?.data || [];
}

// 2. Tạo một vùng mới
export async function createZone(payload: Partial<Zone>): Promise<Zone> {
  const response = await axiosInstance.post<ApiResponse<Zone>>('/zones', payload);
  return response.data?.data;
}

// 3. Cập nhật vùng
export async function updateZone(id: string, payload: Partial<Zone>): Promise<Zone> {
  const response = await axiosInstance.patch<ApiResponse<Zone>>(`/zones/${id}`, payload);
  return response.data?.data;
}

// 4. Xóa vùng
export async function deleteZone(id: string): Promise<void> {
  await axiosInstance.delete(`/zones/${id}`);
}

// 5. Lưu toàn bộ danh sách vùng theo Camera (Atomic batch save)
export async function saveBatchZones(cameraId: string, zones: Partial<Zone>[]): Promise<Zone[]> {
  const response = await axiosInstance.post<ApiResponse<Zone[]>>('/zones/batch', {
    camera_id: cameraId,
    zones,
  });
  return response.data?.data || [];
}

// 6. Lấy dữ liệu tracking trực tiếp (AI Bounding Boxes & Tracks)
export async function fetchLiveTracking(cameraId: string): Promise<LiveTrackingData> {
  const url = `${ENV_CONFIG.AI_BASE_URL}/tracking/live-data?camera_id=${encodeURIComponent(cameraId)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch live tracking data: ${res.statusText}`);
  }
  return res.json();
}
