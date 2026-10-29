import { ZonePoint } from '@/types/zone.types';

/**
 * Thuật toán Ray-Casting xác định 1 điểm có nằm trong đa giác hay không
 * @param point [x, y] Tọa độ chuẩn hóa 0..1
 * @param vs Danh sách đỉnh đa giác [[x, y], ...]
 */
export function isPointInPolygon(point: ZonePoint, vs: ZonePoint[]): boolean {
  if (!vs || vs.length < 3) return false;
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const xi = vs[i][0];
    const yi = vs[i][1];
    const xj = vs[j][0];
    const yj = vs[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Kiểm tra xem người (Bounding Box) có nằm trong khu vực (Polygon) không.
 * Sử dụng vị trí bàn chân (foot: đáy bbox) và tâm thân người (center)
 */
export function isTrackInZone(
  bbox: [number, number, number, number],
  frameW: number,
  frameH: number,
  polygon: ZonePoint[],
): boolean {
  if (!polygon || polygon.length < 3 || frameW <= 0 || frameH <= 0) return false;

  const [x1, y1, x2, y2] = bbox;

  // 1. Vị trí tiếp đất (Chân người) - chuẩn hóa 0..1
  const footPoint: ZonePoint = [
    (x1 + x2) / (2 * frameW),
    Math.min(y2 / frameH, 1.0),
  ];

  // 2. Tâm hộp (Center) - chuẩn hóa 0..1
  const centerPoint: ZonePoint = [
    (x1 + x2) / (2 * frameW),
    (y1 + y2) / (2 * frameH),
  ];

  // 3. Điểm 80% thân dưới (Lower torso)
  const lowerPoint: ZonePoint = [
    (x1 + x2) / (2 * frameW),
    (y1 + 0.8 * (y2 - y1)) / frameH,
  ];

  return (
    isPointInPolygon(footPoint, polygon) ||
    isPointInPolygon(centerPoint, polygon) ||
    isPointInPolygon(lowerPoint, polygon)
  );
}

/**
 * Tính trọng tâm của đa giác để đặt label nhãn khu vực
 */
export function getPolygonCenter(vs: ZonePoint[]): ZonePoint {
  if (!vs || vs.length === 0) return [0.5, 0.5];
  let sumX = 0;
  let sumY = 0;
  for (const pt of vs) {
    sumX += pt[0];
    sumY += pt[1];
  }
  return [sumX / vs.length, sumY / vs.length];
}

/**
 * Các mẫu khu vực thiết lập nhanh cho camera giám sát
 */
export const ZONE_PRESETS = [
  {
    name: 'Khu vực Cửa chính',
    type: 'POLYGON' as const,
    color: '#00f0ff', // Cyan
    points: [
      [0.08, 0.15],
      [0.45, 0.15],
      [0.48, 0.85],
      [0.08, 0.85],
    ] as ZonePoint[],
  },
  {
    name: 'Khu vực Để xe',
    type: 'POLYGON' as const,
    color: '#10b981', // Emerald
    points: [
      [0.46, 0.35],
      [0.92, 0.35],
      [0.92, 0.95],
      [0.46, 0.95],
    ] as ZonePoint[],
  },
  {
    name: 'Khu vực Cầu thang',
    type: 'POLYGON' as const,
    color: '#f59e0b', // Amber
    points: [
      [0.55, 0.08],
      [0.92, 0.08],
      [0.92, 0.42],
      [0.55, 0.42],
    ] as ZonePoint[],
  },
  {
    name: 'Hành lang di chuyển',
    type: 'POLYGON' as const,
    color: '#8b5cf6', // Violet
    points: [
      [0.25, 0.1],
      [0.75, 0.1],
      [0.75, 0.9],
      [0.25, 0.9],
    ] as ZonePoint[],
  },
];
