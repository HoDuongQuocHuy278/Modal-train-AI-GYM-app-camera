import { describe, it, expect } from 'vitest';
import {
  bboxToViewBoxRect,
  clientToNormalizedPoint,
  computeContainedMediaRect,
  isPointInPolygon,
  isTrackInZone,
  normalizedToViewBox,
} from '../../utils/geometry';
import { ZonePoint } from '../../types/zone.types';

describe('Zone Geometry, 16:9 Projection, Boundary & Resize Invariance', () => {
  const square: ZonePoint[] = [
    [0.2, 0.2],
    [0.6, 0.2],
    [0.6, 0.6],
    [0.2, 0.6],
  ];

  it('Should accurately convert clicks on 16:9 image across desktop, tablet, and mobile container sizes', () => {
    const mediaAspect16_9 = 16 / 9;
    // Physical target is 25% X, 75% Y on the 16:9 image across different responsive boxes
    const containers = [
      { left: 40, top: 100, width: 960, height: 540 }, // Exact 16:9 desktop
      { left: 20, top: 80, width: 1200, height: 500 }, // Wide screen constrained by max-height (pillarboxed horizontally)
      { left: 10, top: 60, width: 600, height: 420 },  // Tablet (letterboxed vertically)
      { left: 0, top: 0, width: 320, height: 220 },    // Mobile
    ];

    for (const rect of containers) {
      const contained = computeContainedMediaRect(
        rect.width,
        rect.height,
        mediaAspect16_9,
      );
      const clickX = rect.left + contained.offsetX + contained.width * 0.25;
      const clickY = rect.top + contained.offsetY + contained.height * 0.75;

      const norm = clientToNormalizedPoint(clickX, clickY, rect, mediaAspect16_9);
      expect(norm[0]).toBeCloseTo(0.25, 3);
      expect(norm[1]).toBeCloseTo(0.75, 3);

      // ViewBox round-trip on 1000x563 16:9 viewBox
      const [vx, vy] = normalizedToViewBox(norm, 1000, 563);
      expect(vx).toBeCloseTo(250, 0);
      expect(vy).toBeCloseTo(422.25, 0);
    }
  });

  it('Should handle inside, outside, and exact boundary points consistently with OpenCV', () => {
    expect(isPointInPolygon([0.4, 0.4], square)).toBe(true);
    expect(isPointInPolygon([0.1, 0.4], square)).toBe(false);
    // Point lying exactly on left edge & vertex
    expect(isPointInPolygon([0.2, 0.4], square)).toBe(true);
    expect(isPointInPolygon([0.2, 0.2], square)).toBe(true);

    // Person bbox inside/on edge of 1920x1080 frame
    expect(isTrackInZone([384, 300, 500, 540], 1920, 1080, square)).toBe(true);
    // Person completely outside
    expect(isTrackInZone([10, 10, 100, 120], 1920, 1080, square)).toBe(false);
  });

  it('Should align original-frame AI bbox and normalized polygon in SVG viewBox space', () => {
    const rect = bboxToViewBoxRect([480, 270, 960, 810], 1920, 1080, 1600, 900);
    expect(rect.x).toBeCloseTo(400, 3);
    expect(rect.y).toBeCloseTo(225, 3);
    expect(rect.width).toBeCloseTo(400, 3);
    expect(rect.height).toBeCloseTo(450, 3);
  });
});
