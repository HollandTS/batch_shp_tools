/**
 * Helper functions for lasso selection on sprite frames.
 */

export interface Point {
  x: number;
  y: number;
}

/**
 * Standard ray-casting algorithm to test if a point is inside a polygon.
 */
export function isPointInPolygon(px: number, py: number, polygon: Point[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Finds all unique non-zero palette indices contained within the given lasso polygon
 * mapped to the frame's pixel coordinates.
 */
export function getPaletteIndicesInLasso(
  polygon: Point[],
  frameWidth: number,
  frameHeight: number,
  originalIndices: Uint8Array,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): number[] {
  if (polygon.length < 3 || !originalIndices) return [];

  // Bounding box of the lasso polygon
  let polyMinX = Infinity, polyMinY = Infinity;
  let polyMaxX = -Infinity, polyMaxY = -Infinity;
  for (const pt of polygon) {
    if (pt.x < polyMinX) polyMinX = pt.x;
    if (pt.x > polyMaxX) polyMaxX = pt.x;
    if (pt.y < polyMinY) polyMinY = pt.y;
    if (pt.y > polyMaxY) polyMaxY = pt.y;
  }

  // Clamped bounds to canvas/frame
  const startX = Math.max(0, Math.floor(polyMinX));
  const endX = Math.min(maxX - minX, Math.ceil(polyMaxX));
  const startY = Math.max(0, Math.floor(polyMinY));
  const endY = Math.min(maxY - minY, Math.ceil(polyMaxY));

  const foundIndices = new Set<number>();

  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      if (isPointInPolygon(x, y, polygon)) {
        const origX = x + minX;
        const origY = y + minY;
        if (origX >= 0 && origX < frameWidth && origY >= 0 && origY < frameHeight) {
          const idx = origY * frameWidth + origX;
          const palIdx = originalIndices[idx];
          if (palIdx !== 0 && palIdx !== undefined) {
            foundIndices.add(palIdx);
          }
        }
      }
    }
  }

  return Array.from(foundIndices);
}
