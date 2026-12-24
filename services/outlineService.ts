import { OutlineState, Palette, RGB } from '../types';
import { findNearestColor } from './paletteService';

export function hexToRgb(hex: string): RGB {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return { r: 0, g: 0, b: 0 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

export function applyOutline(
  imageData: ImageData,
  originalIndices: Uint8Array | null,
  palette: Palette | null,
  outline: OutlineState
): ImageData {
  if (!outline || !outline.enabled) {
    return imageData;
  }

  const sw = imageData.width;
  const sh = imageData.height;
  if (sw <= 0 || sh <= 0) return imageData;

  const src = imageData.data;
  const outData = new Uint8ClampedArray(src);

  const is8Neighbor = outline.diagonals ?? false;
  const neighbors = is8Neighbor
    ? [
        [-1, 0], [1, 0], [0, -1], [0, 1],
        [-1, -1], [1, -1], [-1, 1], [1, 1]
      ]
    : [
        [-1, 0], [1, 0], [0, -1], [0, 1]
      ];

  const parsedCustom = hexToRgb(outline.customColor || '#000000');
  const mult = (outline.brightness ?? 100) / 100;

  if (outline.mode === 'outer') {
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const currentAlpha = src[idx + 3];

        if (currentAlpha <= 128) {
          // Check if adjacent to an opaque pixel
          let sourceR = 0, sourceG = 0, sourceB = 0;
          let foundNeighbor = false;

          for (const [dx, dy] of neighbors) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < sw && ny >= 0 && ny < sh) {
              const nIdx = (ny * sw + nx) * 4;
              if (src[nIdx + 3] > 128) {
                if (outline.useColorRange && originalIndices) {
                  const origIdx = originalIndices[ny * sw + nx];
                  const minR = Math.min(outline.rangeStart, outline.rangeEnd);
                  const maxR = Math.max(outline.rangeStart, outline.rangeEnd);
                  if (origIdx < minR || origIdx > maxR) {
                    continue;
                  }
                }
                sourceR = src[nIdx];
                sourceG = src[nIdx + 1];
                sourceB = src[nIdx + 2];
                foundNeighbor = true;
                break;
              }
            }
          }

          if (foundNeighbor) {
            let r = 0, g = 0, b = 0;
            if (outline.colorSource === 'custom') {
              r = Math.min(255, Math.max(0, Math.round(parsedCustom.r * mult)));
              g = Math.min(255, Math.max(0, Math.round(parsedCustom.g * mult)));
              b = Math.min(255, Math.max(0, Math.round(parsedCustom.b * mult)));
            } else if (outline.colorSource === 'darkened') {
              r = Math.min(255, Math.max(0, Math.round(sourceR * mult)));
              g = Math.min(255, Math.max(0, Math.round(sourceG * mult)));
              b = Math.min(255, Math.max(0, Math.round(sourceB * mult)));
            } else {
              // palette source
              r = Math.min(255, Math.max(0, Math.round(sourceR * mult)));
              g = Math.min(255, Math.max(0, Math.round(sourceG * mult)));
              b = Math.min(255, Math.max(0, Math.round(sourceB * mult)));
            }

            if ((outline.paletteSnap || outline.colorSource === 'palette') && palette && palette.length > 0) {
              const nearestIdx = findNearestColor(r, g, b, palette);
              const near = palette[nearestIdx];
              r = near.r;
              g = near.g;
              b = near.b;
            }

            outData[idx] = r;
            outData[idx + 1] = g;
            outData[idx + 2] = b;
            outData[idx + 3] = 255;
          }
        }
      }
    }
  } else {
    // 'inner' mode: darken/recolor existing edge pixels
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const currentAlpha = src[idx + 3];

        if (currentAlpha > 128) {
          if (outline.useColorRange && originalIndices) {
            const origIdx = originalIndices[y * sw + x];
            const minR = Math.min(outline.rangeStart, outline.rangeEnd);
            const maxR = Math.max(outline.rangeStart, outline.rangeEnd);
            if (origIdx < minR || origIdx > maxR) {
              continue;
            }
          }

          let isEdge = false;
          for (const [dx, dy] of neighbors) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= sw || ny < 0 || ny >= sh) {
              isEdge = true;
              break;
            } else {
              const nIdx = (ny * sw + nx) * 4;
              if (src[nIdx + 3] <= 128) {
                isEdge = true;
                break;
              }
            }
          }

          if (isEdge) {
            let r = src[idx];
            let g = src[idx + 1];
            let b = src[idx + 2];

            if (outline.colorSource === 'custom') {
              r = Math.min(255, Math.max(0, Math.round(parsedCustom.r * mult)));
              g = Math.min(255, Math.max(0, Math.round(parsedCustom.g * mult)));
              b = Math.min(255, Math.max(0, Math.round(parsedCustom.b * mult)));
            } else {
              r = Math.min(255, Math.max(0, Math.round(r * mult)));
              g = Math.min(255, Math.max(0, Math.round(g * mult)));
              b = Math.min(255, Math.max(0, Math.round(b * mult)));
            }

            if ((outline.paletteSnap || outline.colorSource === 'palette') && palette && palette.length > 0) {
              const nearestIdx = findNearestColor(r, g, b, palette);
              const near = palette[nearestIdx];
              r = near.r;
              g = near.g;
              b = near.b;
            }

            outData[idx] = r;
            outData[idx + 1] = g;
            outData[idx + 2] = b;
          }
        }
      }
    }
  }

  return new ImageData(outData, sw, sh);
}
