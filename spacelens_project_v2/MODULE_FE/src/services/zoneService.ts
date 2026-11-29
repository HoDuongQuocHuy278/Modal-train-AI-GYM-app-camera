import {
  AnalyticsPipelineEvent,
  LiveTrackingData,
  Zone,
} from '@/types/zone.types';
import { ApiResponse } from '@/types/api.types';
import { axiosInstance } from './index';
import { ENV_CONFIG } from '@/configs/env.config';

/**
 * ZONE SERVICE: Quản lý khu vực giám sát và dữ liệu thời gian thực
 */

export async function fetchZonesByCamera(cameraId?: string): Promise<Zone[]> {
  const response = await axiosInstance.get<ApiResponse<Zone[]>>('/zones', {
    params: cameraId ? { camera_id: cameraId } : undefined,
  });
  return response.data?.data || [];
}

export async function createZone(payload: Partial<Zone>): Promise<Zone> {
  const response = await axiosInstance.post<ApiResponse<Zone>>('/zones', payload);
  return response.data?.data;
}

export async function updateZone(id: string, payload: Partial<Zone>): Promise<Zone> {
  const response = await axiosInstance.patch<ApiResponse<Zone>>(`/zones/${id}`, payload);
  return response.data?.data;
}

export async function deleteZone(id: string): Promise<void> {
  await axiosInstance.delete(`/zones/${id}`);
}

export async function saveBatchZones(
  cameraId: string,
  zones: Partial<Zone>[],
): Promise<Zone[]> {
  const response = await axiosInstance.post<ApiResponse<Zone[]>>('/zones/batch', {
    camera_id: cameraId,
    zones,
  });
  return response.data?.data || [];
}

export async function fetchLiveTracking(cameraId: string): Promise<LiveTrackingData> {
  const url = `${ENV_CONFIG.AI_BASE_URL}/tracking/live-data?camera_id=${encodeURIComponent(
    cameraId,
  )}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch live tracking data: ${res.statusText}`);
  }
  return res.json();
}

export async function fetchAnalyticsEvents(
  cameraId: string,
  limit = 30,
): Promise<AnalyticsPipelineEvent[]> {
  const url = `${ENV_CONFIG.AI_BASE_URL}/tracking/analytics-events?camera_id=${encodeURIComponent(
    cameraId,
  )}&limit=${limit}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.events) ? json.events : [];
  } catch {
    return [];
  }
}
