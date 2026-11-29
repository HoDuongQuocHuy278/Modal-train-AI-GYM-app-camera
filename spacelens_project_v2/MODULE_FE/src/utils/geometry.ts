import { ZonePoint } from '@/types/zone.types';

/**
 * Check if point lies on segment [a, b] within tolerance so boundary points are handled identically to OpenCV.
 */
export function isPointOnSegment(
  point: ZonePoint,
  a: ZonePoint,
  b: ZonePoint,
  eps = 1e-6,
): boolean {
  const [px, py] = point;
  const [ax, ay] = a;
  const [bx, by] = b;

  if (
    px < Math.min(ax, bx) - eps ||
    px > Math.max(ax, bx) + eps ||
    py < Math.min(ay, by) - eps ||
    py > Math.max(ay, by) + eps
  ) {
    return false;
  }

  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len <= eps) {
    return Math.hypot(px - ax, py - ay) <= eps;
  }

  const cross = Math.abs((px - ax) * dy - (py - ay) * dx);
  return cross / len <= eps;
}

/**
 * Ray-Casting with boundary inclusion: returns true when inside OR on polygon edge/vertex.
 */
export function isPointInPolygon(point: ZonePoint, vs: ZonePoint[]): boolean {
  if (!vs || vs.length < 3) return false;
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    if (isPointOnSegment(point, vs[j], vs[i])) {
      return true;
    }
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
 * Determine whether a detected person bounding box (in original frame pixel space)
 * overlaps with a normalized zone polygon ([0..1, 0..1]).
 */
export function isTrackInZone(
  bbox: [number, number, number, number],
  frameW: number,
  frameH: number,
  polygon: ZonePoint[],
): boolean {
  if (!polygon || polygon.length < 3 || frameW <= 0 || frameH <= 0) return false;

  const [x1, y1, x2, y2] = bbox;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

  const centerX = clamp01((x1 + x2) / (2 * frameW));
  const footPoint: ZonePoint = [centerX, clamp01(y2 / frameH)];
  const centerPoint: ZonePoint = [centerX, clamp01((y1 + y2) / (2 * frameH))];
  const lowerPoint: ZonePoint = [
    centerX,
    clamp01((y1 + 0.8 * (y2 - y1)) / frameH),
  ];

  return (
    isPointInPolygon(footPoint, polygon) ||
    isPointInPolygon(centerPoint, polygon) ||
    isPointInPolygon(lowerPoint, polygon)
  );
}

/**
 * Compute rendered rectangle for media inside a container under object-fit: contain / preserveAspectRatio="xMidYMid meet".
 */
export function computeContainedMediaRect(
  containerWidth: number,
  containerHeight: number,
  mediaAspect: number,
): { offsetX: number; offsetY: number; width: number; height: number } {
  if (containerWidth <= 0 || containerHeight <= 0 || mediaAspect <= 0) {
    return {
      offsetX: 0,
      offsetY: 0,
      width: Math.max(0, containerWidth),
      height: Math.max(0, containerHeight),
    };
  }

  const containerAspect = containerWidth / containerHeight;
  if (containerAspect > mediaAspect) {
    const width = containerHeight * mediaAspect;
    return {
      offsetX: (containerWidth - width) / 2,
      offsetY: 0,
      width,
      height: containerHeight,
    };
  }

  const height = containerWidth / mediaAspect;
  return {
    offsetX: 0,
    offsetY: (containerHeight - height) / 2,
    width: containerWidth,
    height,
  };
}

/**
 * Convert client pointer coordinates accurately to normalized media coordinates [0.005..0.995].
 */
export function clientToNormalizedPoint(
  clientX: number,
  clientY: number,
  containerRect: { left: number; top: number; width: number; height: number },
  mediaAspect: number,
): ZonePoint {
  if (containerRect.width <= 0 || containerRect.height <= 0) {
    return [0.5, 0.5];
  }

  const contained = computeContainedMediaRect(
    containerRect.width,
    containerRect.height,
    mediaAspect,
  );
  if (contained.width <= 0 || contained.height <= 0) {
    return [0.5, 0.5];
  }

  const rawX = (clientX - containerRect.left - contained.offsetX) / contained.width;
  const rawY = (clientY - containerRect.top - contained.offsetY) / contained.height;
  const x = Math.max(0.005, Math.min(0.995, rawX));
  const y = Math.max(0.005, Math.min(0.995, rawY));
  return [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
}

export function normalizedToViewBox(
  point: ZonePoint,
  viewW: number,
  viewH: number,
): [number, number] {
  return [point[0] * viewW, point[1] * viewH];
}

export function bboxToViewBoxRect(
  bbox: [number, number, number, number],
  frameW: number,
  frameH: number,
  viewW: number,
  viewH: number,
): { x: number; y: number; width: number; height: number } {
  const safeW = frameW > 0 ? frameW : viewW;
  const safeH = frameH > 0 ? frameH : viewH;
  const [x1, y1, x2, y2] = bbox;
  const sx = (x1 / safeW) * viewW;
  const sy = (y1 / safeH) * viewH;
  const sw = Math.max(1, ((x2 - x1) / safeW) * viewW);
  const sh = Math.max(1, ((y2 - y1) / safeH) * viewH);
  return { x: sx, y: sy, width: sw, height: sh };
}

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

export const ZONE_PRESETS = [
  {
    name: 'Khu vực Cửa chính',
    type: 'POLYGON' as const,
    color: '#0d7480',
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
    color: '#156245',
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
    color: '#d97706',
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
    color: '#0e8ac8',
    points: [
      [0.25, 0.1],
      [0.75, 0.1],
      [0.75, 0.9],
      [0.25, 0.9],
    ] as ZonePoint[],
  },
];
