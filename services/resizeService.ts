
import { ShpFrame, Palette } from '../types';
import { findNearestColor } from './paletteService';

export type ResizeAlgorithm = 'nearest' | 'smooth' | 'high-res';

/**
 * Lanczos windowed sinc function
 */
function sinc(x: number): number {
  if (x === 0) return 1;
  const pix = Math.PI * x;
  return Math.sin(pix) / pix;
}

function lanczos(x: number, a: number): number {
  if (Math.abs(x) >= a) return 0;
  return sinc(x) * sinc(x / a);
}

export function resizeIndexedFrame(
  frame: ShpFrame,
  scale: number,
  algorithm: ResizeAlgorithm = 'nearest',
  palette: Palette | null = null
): ShpFrame {
  if (!frame || frame.width <= 0 || frame.height <= 0 || !frame.originalIndices) {
    return { ...frame };
  }

  const targetW = Math.max(1, Math.round(frame.width * scale));
  const targetH = Math.max(1, Math.round(frame.height * scale));
  const newIndices = new Uint8Array(targetW * targetH);

  const xRatio = frame.width / targetW;
  const yRatio = frame.height / targetH;

  // NEAREST NEIGHBOR (Simple & Fast)
  if (algorithm === 'nearest' || !palette) {
    for (let y = 0; y < targetH; y++) {
      const srcY = Math.min(Math.floor(y * yRatio), frame.height - 1);
      for (let x = 0; x < targetW; x++) {
        const srcX = Math.min(Math.floor(x * xRatio), frame.width - 1);
        newIndices[y * targetW + x] = frame.originalIndices[srcY * frame.width + srcX];
      }
    }
  } 
  // HIGH-RES (Lanczos3 Interpolation)
  else if (algorithm === 'high-res' && palette) {
    const a = 3; // Lanczos window size
    
    // Intermediate buffers for separable pass
    // Pass 1: Horizontal
    const tempRGBA = new Float32Array(targetW * frame.height * 4);

    for (let y = 0; y < frame.height; y++) {
      for (let x = 0; x < targetW; x++) {
        const srcX = x * xRatio;
        const xStart = Math.max(0, Math.floor(srcX) - a + 1);
        const xEnd = Math.min(frame.width - 1, Math.floor(srcX) + a);
        
        let r = 0, g = 0, b = 0, alpha = 0, weightSum = 0;
        
        for (let ix = xStart; ix <= xEnd; ix++) {
          const w = lanczos(srcX - ix, a);
          const pIdx = frame.originalIndices[y * frame.width + ix];
          if (pIdx !== 0) {
            const color = palette[pIdx];
            r += color.r * w;
            g += color.g * w;
            b += color.b * w;
            alpha += 255 * w;
          }
          weightSum += w;
        }

        const idx = (y * targetW + x) * 4;
        if (weightSum > 0) {
          tempRGBA[idx] = r / weightSum;
          tempRGBA[idx + 1] = g / weightSum;
          tempRGBA[idx + 2] = b / weightSum;
          tempRGBA[idx + 3] = alpha / weightSum;
        }
      }
    }

    // Pass 2: Vertical
    for (let x = 0; x < targetW; x++) {
      for (let y = 0; y < targetH; y++) {
        const srcY = y * yRatio;
        const yStart = Math.max(0, Math.floor(srcY) - a + 1);
        const yEnd = Math.min(frame.height - 1, Math.floor(srcY) + a);
        
        let r = 0, g = 0, b = 0, alpha = 0, weightSum = 0;

        for (let iy = yStart; iy <= yEnd; iy++) {
          const w = lanczos(srcY - iy, a);
          const idx = (iy * targetW + x) * 4;
          r += tempRGBA[idx] * w;
          g += tempRGBA[idx + 1] * w;
          b += tempRGBA[idx + 2] * w;
          alpha += tempRGBA[idx + 3] * w;
          weightSum += w;
        }

        if (weightSum > 0) {
          const finalA = alpha / weightSum;
          if (finalA < 128) {
            newIndices[y * targetW + x] = 0;
          } else {
            const finalR = Math.max(0, Math.min(255, r / weightSum));
            const finalG = Math.max(0, Math.min(255, g / weightSum));
            const finalB = Math.max(0, Math.min(255, b / weightSum));
            newIndices[y * targetW + x] = findNearestColor(finalR, finalG, finalB, palette);
          }
        }
      }
    }
  }
  // SMOOTH (RGBA Interpolation -> Re-indexing)
  else {
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x++) {
        const gx = x * xRatio;
        const gy = y * yRatio;
        const gxi = Math.floor(gx);
        const gyi = Math.floor(gy);
        const xDiff = gx - gxi;
        const yDiff = gy - gyi;

        const getRGBA = (ix: number, iy: number) => {
          const sX = Math.min(Math.max(0, ix), frame.width - 1);
          const sY = Math.min(Math.max(0, iy), frame.height - 1);
          const pIdx = frame.originalIndices[sY * frame.width + sX];
          if (pIdx === 0) return { r: 0, g: 0, b: 0, a: 0 };
          const color = palette![pIdx];
          return { r: color.r, g: color.g, b: color.b, a: 255 };
        };

        const c00 = getRGBA(gxi, gyi);
        const c10 = getRGBA(gxi + 1, gyi);
        const c01 = getRGBA(gxi, gyi + 1);
        const c11 = getRGBA(gxi + 1, gyi + 1);

        // Bilinear mix for R, G, B, and A
        const lerp = (v1: number, v2: number, v3: number, v4: number) => 
          v1 * (1 - xDiff) * (1 - yDiff) + 
          v2 * xDiff * (1 - yDiff) + 
          v3 * (1 - xDiff) * yDiff + 
          v4 * xDiff * yDiff;

        const r = lerp(c00.r, c10.r, c01.r, c11.r);
        const g = lerp(c00.g, c10.g, c01.g, c11.g);
        const b = lerp(c00.b, c10.b, c01.b, c11.b);
        const a = lerp(c00.a, c10.a, c01.a, c11.a);

        // If the resulting pixel is mostly transparent, keep it Index 0
        if (a < 128) {
          newIndices[y * targetW + x] = 0;
        } else {
          newIndices[y * targetW + x] = findNearestColor(r, g, b, palette!);
        }
      }
    }
  }

  // Recalculate content bounds for the new shrunk/expanded frame
  let minX = targetW, minY = targetH, maxX = -1, maxY = -1;
  for (let i = 0; i < newIndices.length; i++) {
    if (newIndices[i] !== 0) {
      const px = i % targetW;
      const py = Math.floor(i / targetW);
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
  }

  return {
    ...frame,
    width: targetW,
    height: targetH,
    x: Math.round(frame.x * scale),
    y: Math.round(frame.y * scale),
    originalIndices: newIndices,
    contentBounds: (maxX === -1) 
        ? { minX: 0, minY: 0, maxX: 0, maxY: 0 } 
        : { minX, minY, maxX, maxY }
  };
}
