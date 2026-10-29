import { PersonProfile } from '@/types/person.types';
import { ApiResponse } from '@/types/api.types';
import { axiosInstance } from './index';

/**
 * PERSON SERVICE: Quản lý hồ sơ định danh người, nhận dạng ReID và lưu nhật ký di chuyển trong ngày
 */

export async function fetchPersons(cameraId?: string): Promise<PersonProfile[]> {
  const response = await axiosInstance.get<ApiResponse<PersonProfile[]>>('/persons', {
    params: cameraId ? { camera_id: cameraId } : undefined,
  });
  return response.data?.data || [];
}

export async function fetchPersonById(id: string): Promise<PersonProfile> {
  const response = await axiosInstance.get<ApiResponse<PersonProfile>>(`/persons/${id}`);
  return response.data?.data;
}

export async function upsertPerson(payload: Partial<PersonProfile>): Promise<PersonProfile> {
  const response = await axiosInstance.post<ApiResponse<PersonProfile>>('/persons', payload);
  return response.data?.data;
}

export async function updatePerson(id: string, payload: Partial<PersonProfile>): Promise<PersonProfile> {
  const response = await axiosInstance.patch<ApiResponse<PersonProfile>>(`/persons/${id}`, payload);
  return response.data?.data;
}

export async function recordPersonEvent(
  id: string,
  event: 'ENTRY' | 'EXIT' | 'DWELL' | 'TRANSITION',
  zoneName: string,
  cameraCode?: string,
): Promise<PersonProfile> {
  const response = await axiosInstance.post<ApiResponse<PersonProfile>>(`/persons/${id}/event`, {
    event,
    zone_name: zoneName,
    camera_code: cameraCode,
  });
  return response.data?.data;
}

export async function deletePerson(id: string): Promise<void> {
  await axiosInstance.delete(`/persons/${id}`);
}
