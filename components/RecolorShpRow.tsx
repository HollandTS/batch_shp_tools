import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ShpData, Palette, EditorState } from '../types';
import { applyOutline } from '../services/outlineService';
import { getPaletteIndicesInLasso, Point } from '../services/lassoService';

interface RecolorShpRowProps {
  shp: ShpData;
  palette: Palette | null;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  filters: {
    sharpness: number;
    hue: number;
    saturation: number;
    brightness: number;
    contrast: number;
    paletteView: boolean;
    ignoredColors: Set<number>;
    selectiveColors: Set<number>;
    outline?: any;
    zoom?: number;
  };
  reducedView: boolean;
  isPickingColor: boolean;
  isLassoing: boolean;
  hasAnyIndividualEdit: boolean;
  onPickColor: (idx: number) => void;
  onPickColors: (indices: number[]) => void;
}

export const RecolorShpRow: React.FC<RecolorShpRowProps> = ({
  shp,
  palette,
  setState,
  filters,
  reducedView,
  isPickingColor,
  isLassoing,
  hasAnyIndividualEdit,
  onPickColor,
  onPickColors
}) => {
  const [frameOffset, setFrameOffset] = useState(0);

  // Check if this SHP is affected by recoloring
  const isUnaffected = !!shp.disableRecolor || (hasAnyIndividualEdit && !shp.individualEdit);

  const displayFrames = useMemo(() => {
    const all = shp.hasShadows === false ? shp.frames.slice(0, Math.floor(shp.frames.length / 2)) : shp.frames;
    if (reducedView) {
      return all.slice(frameOffset, frameOffset + 6);
    }
    return all;
  }, [shp.frames, shp.hasShadows, reducedView, frameOffset]);

  const totalFrames = shp.hasShadows === false ? Math.floor(shp.frames.length / 2) : shp.frames.length;

  return (
    <div className={`border rounded-xl overflow-hidden transition-all duration-200 ${
      isUnaffected 
        ? 'border-neutral-800/50 bg-neutral-950/70 opacity-45 grayscale-[35%]' 
        : 'border-neutral-800 bg-neutral-900/50'
    }`}>
      <div className="p-4 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-sm text-neutral-200">{shp.name}</h3>
            {isUnaffected && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-neutral-800 text-neutral-400 border border-neutral-700 uppercase tracking-wider">
                {shp.disableRecolor ? 'Recolor Disabled' : 'Excluded from editing'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 mt-2">
            <span className="text-xs text-neutral-500">
              {shp.width}x{shp.height} ({totalFrames} frames)
            </span>
            <label className="flex items-center gap-2 cursor-pointer group">
              <input 
                type="checkbox" 
                checked={shp.hasShadows === false} 
                onChange={e => {
                  setState(prev => ({
                    ...prev,
                    shps: prev.shps.map(s => s.id === shp.id ? { ...s, hasShadows: !e.target.checked } : s)
                  }));
                }}
                className="w-3.5 h-3.5 bg-neutral-800 border-neutral-700 rounded text-blue-600 focus:ring-0" 
              />
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-300">No Shadows</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer group">
              <input 
                type="checkbox" 
                checked={!!shp.disableRecolor} 
                onChange={e => {
                  setState(prev => ({
                    ...prev,
                    shps: prev.shps.map(s => s.id === shp.id ? { ...s, disableRecolor: e.target.checked } : s)
                  }));
                }}
                className="w-3.5 h-3.5 bg-neutral-800 border-neutral-700 rounded text-red-600 focus:ring-0" 
              />
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-300">Disable Recoloring</span>
            </label>

            {/* Individual editing checkbox directly next to disable recoloring */}
            <label className="flex items-center gap-2 cursor-pointer group">
              <input 
                type="checkbox" 
                checked={!!shp.individualEdit} 
                onChange={e => {
                  setState(prev => ({
                    ...prev,
                    shps: prev.shps.map(s => s.id === shp.id ? { ...s, individualEdit: e.target.checked } : s)
                  }));
                }}
                className="w-3.5 h-3.5 bg-neutral-800 border-neutral-700 rounded text-cyan-600 focus:ring-0" 
              />
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-300">Individual editing</span>
            </label>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {reducedView && (
            <div className="flex items-center gap-2 bg-black/40 px-2 py-1 rounded-lg border border-neutral-800">
              <button 
                type="button" 
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFrameOffset(prev => Math.max(0, prev - 1)); }}
                disabled={frameOffset === 0}
                className="text-neutral-500 hover:text-white disabled:opacity-30"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
              </button>
              <span className="text-[9px] font-mono text-neutral-400 w-16 text-center uppercase tracking-tighter">
                {frameOffset + 1}-{Math.min(frameOffset + 6, totalFrames)} / {totalFrames}
              </span>
              <button 
                type="button" 
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFrameOffset(prev => Math.min(prev + 1, Math.max(0, totalFrames - 6))); }}
                disabled={frameOffset >= totalFrames - 6}
                className="text-neutral-500 hover:text-white disabled:opacity-30"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 bg-black/40 flex flex-wrap gap-1">
        {displayFrames.map((f, i) => (
          <RecolorFrameView 
            key={i + frameOffset} 
            shp={shp} 
            frame={f} 
            palette={palette} 
            filters={filters} 
            isUnaffected={isUnaffected}
            isPickingColor={isPickingColor}
            isLassoing={isLassoing}
            onPickColor={onPickColor}
            onPickColors={onPickColors}
          />
        ))}
      </div>
    </div>
  );
};

export const RecolorFrameView: React.FC<{ 
  shp: ShpData; 
  frame: any; 
  palette: Palette | null; 
  filters: any;
  isUnaffected: boolean;
  isPickingColor?: boolean;
  isLassoing?: boolean;
  onPickColor?: (idx: number) => void;
  onPickColors?: (indices: number[]) => void;
}> = ({ shp, frame, palette, filters, isUnaffected, isPickingColor, isLassoing, onPickColor, onPickColors }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [lassoPoints, setLassoPoints] = useState<Point[]>([]);
  const isLassoActiveRef = useRef(false);

  // Bounds reference for mapping coordinates
  const boundsRef = useRef({ minX: 0, minY: 0, maxX: 0, maxY: 0 });

  useEffect(() => {
    if (!palette || !canvasRef.current || !frame.originalIndices) return;

    // Find bounding box
    let minX = frame.width, minY = frame.height, maxX = -1, maxY = -1;
    for (let i = 0; i < frame.originalIndices.length; i++) {
      if (frame.originalIndices[i] !== 0) {
        const x = i % frame.width;
        const y = Math.floor(i / frame.width);
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }

    const trimmedW = maxX >= minX ? maxX - minX + 1 : 1;
    const trimmedH = maxY >= minY ? maxY - minY + 1 : 1;
    boundsRef.current = { minX, minY, maxX, maxY };

    const canvas = canvasRef.current;
    canvas.width = trimmedW;
    canvas.height = trimmedH;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, trimmedW, trimmedH);

    const overlay = overlayCanvasRef.current;
    if (overlay) {
      overlay.width = trimmedW;
      overlay.height = trimmedH;
    }

    if (maxX < minX || maxY < minY) return;

    const imgData = ctx.createImageData(trimmedW, trimmedH);

    // If this file won't be affected, render original colors without filters
    if (isUnaffected) {
      for (let y = 0; y < trimmedH; y++) {
        for (let x = 0; x < trimmedW; x++) {
          const origIdx = (y + minY) * frame.width + (x + minX);
          const palIdx = frame.originalIndices[origIdx];
          const outIdx = (y * trimmedW + x) * 4;

          if (palIdx === 0) {
            imgData.data[outIdx + 3] = 0;
          } else {
            const rgb = palette[palIdx] || { r: 0, g: 0, b: 0 };
            imgData.data[outIdx] = rgb.r;
            imgData.data[outIdx + 1] = rgb.g;
            imgData.data[outIdx + 2] = rgb.b;
            imgData.data[outIdx + 3] = 255;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      return;
    }

    // Normal recolored rendering:
    for (let y = 0; y < trimmedH; y++) {
      for (let x = 0; x < trimmedW; x++) {
        const origIdx = (y + minY) * frame.width + (x + minX);
        const palIdx = frame.originalIndices[origIdx];
        const outIdx = (y * trimmedW + x) * 4;

        if (palIdx === 0) {
          imgData.data[outIdx + 3] = 0;
        } else {
          const rgb = palette[palIdx] || { r: 0, g: 0, b: 0 };
          imgData.data[outIdx] = rgb.r;
          imgData.data[outIdx + 1] = rgb.g;
          imgData.data[outIdx + 2] = rgb.b;
          imgData.data[outIdx + 3] = 255;
        }
      }
    }

    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = trimmedW;
    tempCanvas.height = trimmedH;
    const tempCtx = tempCanvas.getContext('2d')!;
    tempCtx.putImageData(imgData, 0, 0);

    const filterCanvas = document.createElement('canvas');
    filterCanvas.width = trimmedW;
    filterCanvas.height = trimmedH;
    const filterCtx = filterCanvas.getContext('2d')!;
    filterCtx.filter = `hue-rotate(${filters.hue}deg) saturate(${filters.saturation}%) brightness(${filters.brightness}%) contrast(${filters.contrast}%)`;
    filterCtx.drawImage(tempCanvas, 0, 0);

    let processedData = filterCtx.getImageData(0, 0, trimmedW, trimmedH);

    // Sharpness
    if (filters.sharpness > 0) {
      const amount = filters.sharpness / 100;
      const weights = [
        0, -amount, 0,
        -amount, 1 + 4 * amount, -amount,
        0, -amount, 0
      ];
      const side = 3;
      const halfSide = 1;
      const src = processedData.data;
      const sw = trimmedW;
      const sh = trimmedH;
      const output = ctx.createImageData(sw, sh);
      const dst = output.data;

      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const sy = y;
          const sx = x;
          const dstOff = (y * sw + x) * 4;
          let r = 0, g = 0, b = 0;

          if (src[dstOff + 3] === 0) {
            dst[dstOff + 3] = 0;
            continue;
          }

          for (let cy = 0; cy < side; cy++) {
            for (let cx = 0; cx < side; cx++) {
              const scy = sy + cy - halfSide;
              const scx = sx + cx - halfSide;
              if (scy >= 0 && scy < sh && scx >= 0 && scx < sw) {
                const srcOff = (scy * sw + scx) * 4;
                const wt = weights[cy * side + cx];
                r += src[srcOff] * wt;
                g += src[srcOff + 1] * wt;
                b += src[srcOff + 2] * wt;
              }
            }
          }
          dst[dstOff] = Math.min(255, Math.max(0, r));
          dst[dstOff + 1] = Math.min(255, Math.max(0, g));
          dst[dstOff + 2] = Math.min(255, Math.max(0, b));
          dst[dstOff + 3] = src[dstOff + 3];
        }
      }
      processedData = output;
    }

    let finalData = ctx.createImageData(trimmedW, trimmedH);
    for (let y = 0; y < trimmedH; y++) {
      for (let x = 0; x < trimmedW; x++) {
        const outIdx = (y * trimmedW + x) * 4;
        const origIdx = (y + minY) * frame.width + (x + minX);
        const originalIdx = frame.originalIndices[origIdx];

        if (originalIdx === 0) {
          finalData.data[outIdx + 3] = 0;
          continue;
        }

        const isIgnored = filters.ignoredColors.has(originalIdx);
        const isSelective = filters.selectiveColors.size > 0 && !filters.selectiveColors.has(originalIdx);

        if (isIgnored || isSelective) {
          const rgb = palette[originalIdx] || { r: 0, g: 0, b: 0 };
          finalData.data[outIdx] = rgb.r;
          finalData.data[outIdx + 1] = rgb.g;
          finalData.data[outIdx + 2] = rgb.b;
          finalData.data[outIdx + 3] = 255;
        } else {
          finalData.data[outIdx] = processedData.data[outIdx];
          finalData.data[outIdx + 1] = processedData.data[outIdx + 1];
          finalData.data[outIdx + 2] = processedData.data[outIdx + 2];
          finalData.data[outIdx + 3] = processedData.data[outIdx + 3];
        }
      }
    }

    if (filters.outline && filters.outline.enabled) {
      const trimmedIndices = new Uint8Array(trimmedW * trimmedH);
      for (let y = 0; y < trimmedH; y++) {
        for (let x = 0; x < trimmedW; x++) {
          trimmedIndices[y * trimmedW + x] = frame.originalIndices[(y + minY) * frame.width + (x + minX)];
        }
      }
      finalData = applyOutline(finalData, trimmedIndices, palette, filters.outline);
    }

    ctx.putImageData(finalData, 0, 0);
  }, [shp, frame, palette, filters, isUnaffected]);

  // Handle Eyedropper Click
  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isPickingColor || isLassoing || !onPickColor) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    const zoom = filters.zoom || 2;
    const x = Math.floor((e.clientX - rect.left) / zoom);
    const y = Math.floor((e.clientY - rect.top) / zoom);

    const { minX, minY, maxX, maxY } = boundsRef.current;
    if (maxX < minX || maxY < minY) return;

    const origX = x + minX;
    const origY = y + minY;

    if (origX < 0 || origX >= frame.width || origY < 0 || origY >= frame.height) return;

    const frameIdx = origY * frame.width + origX;
    const palIdx = frame.originalIndices[frameIdx];

    if (palIdx !== 0 && palIdx !== undefined) {
      onPickColor(palIdx);
    }
  };

  // Handle Lasso drawing
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const zoom = filters.zoom || 2;
    return {
      x: (e.clientX - rect.left) / zoom,
      y: (e.clientY - rect.top) / zoom
    };
  };

  const drawLassoOverlay = (pts: Point[]) => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    if (pts.length < 2) return;
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 2]);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.2)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isLassoing || !onPickColors) return;
    e.preventDefault();
    isLassoActiveRef.current = true;
    const pt = getCanvasCoords(e);
    const initial = [pt];
    setLassoPoints(initial);
    drawLassoOverlay(initial);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isLassoing || !isLassoActiveRef.current) return;
    const pt = getCanvasCoords(e);
    setLassoPoints(prev => {
      const next = [...prev, pt];
      drawLassoOverlay(next);
      return next;
    });
  };

  const handleMouseUp = () => {
    if (!isLassoing || !isLassoActiveRef.current) return;
    isLassoActiveRef.current = false;

    if (lassoPoints.length >= 3 && onPickColors) {
      const { minX, minY, maxX, maxY } = boundsRef.current;
      const capturedIndices = getPaletteIndicesInLasso(
        lassoPoints,
        frame.width,
        frame.height,
        frame.originalIndices,
        minX,
        minY,
        maxX,
        maxY
      );
      if (capturedIndices.length > 0) {
        onPickColors(capturedIndices);
      }
    }

    setLassoPoints([]);
    const overlay = overlayCanvasRef.current;
    if (overlay) {
      const ctx = overlay.getContext('2d');
      ctx?.clearRect(0, 0, overlay.width, overlay.height);
    }
  };

  const zoom = filters.zoom || 2;
  const cursorClass = isLassoing 
    ? 'cursor-crosshair ring-1 ring-cyan-500/50' 
    : isPickingColor 
      ? 'cursor-crosshair hover:ring-1 hover:ring-white' 
      : '';

  return (
    <div className="relative inline-block" style={{ width: canvasRef.current?.width ? canvasRef.current.width * zoom : undefined, height: canvasRef.current?.height ? canvasRef.current.height * zoom : undefined }}>
      <canvas 
        ref={canvasRef}
        className={`image-pixelated block ${cursorClass}`} 
        style={{ imageRendering: 'pixelated', width: '100%', height: '100%' }} 
        onClick={handleClick}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />
      {/* Overlay canvas for rendering active lasso path */}
      <canvas 
        ref={overlayCanvasRef}
        className="absolute inset-0 pointer-events-none"
        style={{ imageRendering: 'pixelated', width: '100%', height: '100%' }}
      />
    </div>
  );
};
