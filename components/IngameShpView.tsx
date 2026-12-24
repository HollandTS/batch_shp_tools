import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ShpData, Palette, EditorState, OutlineState } from '../types';
import { findNearestColor } from '../services/paletteService';
import { applyOutline } from '../services/outlineService';
import { ZoomControls } from './ZoomControls';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';

interface IngameShpViewProps {
  shp: ShpData;
  palette: Palette | null;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  hasAnyIndividualEdit?: boolean;
  filters: {
    sharpness: number;
    hue: number;
    saturation: number;
    brightness: number;
    contrast: number;
    paletteView: boolean;
    ignoredColors: Set<number>;
    selectiveColors: Set<number>;
    outline?: OutlineState;
    zoom?: number;
  };
  bgImage: string | null;
  bgOffsetX?: number;
  bgOffsetY?: number;
  onUpdateBgOffset?: (x: number, y: number) => void;
  onZoomChange?: (zoom: number) => void;
}

export const IngameShpView: React.FC<IngameShpViewProps> = ({
  shp,
  palette,
  setState,
  hasAnyIndividualEdit = false,
  filters,
  bgImage,
  bgOffsetX = 0,
  bgOffsetY = 0,
  onUpdateBgOffset,
  onZoomChange
}) => {
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number }>({ x: 0, y: 0, offsetX: 0, offsetY: 0 });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const zoom = filters.zoom || 2;

  const stageWidth = useMemo(() => Math.max(1, shp.width || (shp.frames[0]?.width || 1)), [shp]);
  const stageHeight = useMemo(() => Math.max(1, shp.height || (shp.frames[0]?.height || 1)), [shp]);

  const totalFrames = useMemo(() => {
    return shp.hasShadows === false
      ? Math.floor(shp.frames.length / 2)
      : shp.frames.length;
  }, [shp.frames.length, shp.hasShadows]);

  // Keep currentFrame bounded if totalFrames changes
  useEffect(() => {
    if (currentFrame >= totalFrames && totalFrames > 0) {
      setCurrentFrame(0);
    }
  }, [totalFrames, currentFrame]);

  // Auto-play timer
  useEffect(() => {
    if (!isPlaying || totalFrames <= 1) return;
    const interval = setInterval(() => {
      setCurrentFrame(prev => (prev + 1) % totalFrames);
    }, 100);
    return () => clearInterval(interval);
  }, [isPlaying, totalFrames]);

  const frame = shp.frames[currentFrame];

  // Render canvas
  useEffect(() => {
    if (!palette || !canvasRef.current || !frame || !frame.originalIndices) return;

    const canvas = canvasRef.current;
    canvas.width = stageWidth;
    canvas.height = stageHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, stageWidth, stageHeight);

    if (frame.width <= 0 || frame.height <= 0) return;

    // 1. Draw frame to temp canvas
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = frame.width;
    tempCanvas.height = frame.height;
    const tempCtx = tempCanvas.getContext('2d')!;
    const imgData = tempCtx.createImageData(frame.width, frame.height);

    for (let i = 0; i < frame.originalIndices.length; i++) {
      const idx = frame.originalIndices[i];
      const dstOff = i * 4;
      if (idx === 0) {
        imgData.data[dstOff + 3] = 0;
      } else {
        const rgb = palette[idx] || { r: 0, g: 0, b: 0 };
        imgData.data[dstOff] = rgb.r;
        imgData.data[dstOff + 1] = rgb.g;
        imgData.data[dstOff + 2] = rgb.b;
        imgData.data[dstOff + 3] = 255;
      }
    }
    tempCtx.putImageData(imgData, 0, 0);

    // 2. Apply filters if recolor is enabled and not unaffected
    const isUnaffected = !!shp.disableRecolor || (hasAnyIndividualEdit && !shp.individualEdit);
    let renderCanvas: HTMLCanvasElement = tempCanvas;

    if (!isUnaffected) {
      const filterCanvas = document.createElement('canvas');
      filterCanvas.width = frame.width;
      filterCanvas.height = frame.height;
      const filterCtx = filterCanvas.getContext('2d')!;
      filterCtx.filter = `hue-rotate(${filters.hue}deg) saturate(${filters.saturation}%) brightness(${filters.brightness}%) contrast(${filters.contrast}%)`;
      filterCtx.drawImage(tempCanvas, 0, 0);

      let finalData = filterCtx.getImageData(0, 0, frame.width, frame.height);

      // Sharpness
      if (filters.sharpness > 0) {
        const amount = filters.sharpness / 100;
        const kernel = [0, -amount, 0, -amount, 1 + 4 * amount, -amount, 0, -amount, 0];
        const side = 3;
        const halfSide = 1;
        const src = finalData.data;
        const sw = finalData.width;
        const sh = finalData.height;
        const output = new Uint8ClampedArray(src.length);

        for (let fy = 0; fy < sh; fy++) {
          for (let fx = 0; fx < sw; fx++) {
            const dstOff = (fy * sw + fx) * 4;
            let r = 0, g = 0, b = 0;
            for (let cy = 0; cy < side; cy++) {
              for (let cx = 0; cx < side; cx++) {
                const scy = Math.min(sh - 1, Math.max(0, fy + cy - halfSide));
                const scx = Math.min(sw - 1, Math.max(0, fx + cx - halfSide));
                const srcOff = (scy * sw + scx) * 4;
                const wt = kernel[cy * side + cx];
                r += src[srcOff] * wt;
                g += src[srcOff + 1] * wt;
                b += src[srcOff + 2] * wt;
              }
            }
            output[dstOff] = Math.max(0, Math.min(255, r));
            output[dstOff + 1] = Math.max(0, Math.min(255, g));
            output[dstOff + 2] = Math.max(0, Math.min(255, b));
            output[dstOff + 3] = src[dstOff + 3];
          }
        }
        finalData = new ImageData(output, sw, sh);
      }

      // Ignored / Selective / Palette View mapping
      for (let i = 0; i < finalData.data.length; i += 4) {
        const srcIdx = i / 4;
        const originalIdx = frame.originalIndices[srcIdx];

        if (finalData.data[i + 3] > 128 && originalIdx !== 0) {
          const isIgnored = filters.ignoredColors.has(originalIdx);
          const isSelective = filters.selectiveColors.size > 0 && !filters.selectiveColors.has(originalIdx);

          if (isIgnored || isSelective) {
            const rgb = palette[originalIdx];
            finalData.data[i] = rgb.r;
            finalData.data[i + 1] = rgb.g;
            finalData.data[i + 2] = rgb.b;
          } else if (filters.paletteView) {
            const nearestIdx = findNearestColor(
              finalData.data[i],
              finalData.data[i + 1],
              finalData.data[i + 2],
              palette
            );
            const nearest = palette[nearestIdx];
            finalData.data[i] = nearest.r;
            finalData.data[i + 1] = nearest.g;
            finalData.data[i + 2] = nearest.b;
          }
        }
      }

      // 3. Apply Outlining if enabled
      if (filters.outline && filters.outline.enabled) {
        const outlinedData = applyOutline(finalData, frame.originalIndices, palette, filters.outline);
        filterCtx.putImageData(outlinedData, 0, 0);
      } else {
        filterCtx.putImageData(finalData, 0, 0);
      }

      renderCanvas = filterCanvas;
    }

    // 4. Draw at frame offsets (x, y)
    ctx.drawImage(renderCanvas, frame.x || 0, frame.y || 0);
  }, [shp, frame, palette, filters, stageWidth, stageHeight]);

  const handlePrev = () => {
    setCurrentFrame(prev => (prev - 1 + totalFrames) % totalFrames);
  };

  const handleNext = () => {
    setCurrentFrame(prev => (prev + 1) % totalFrames);
  };

  const handleTogglePlay = () => {
    setIsPlaying(prev => !prev);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!bgImage || !onUpdateBgOffset) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      offsetX: bgOffsetX,
      offsetY: bgOffsetY
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !onUpdateBgOffset) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    onUpdateBgOffset(dragStartRef.current.offsetX + dx, dragStartRef.current.offsetY + dy);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const isUnaffected = !!shp.disableRecolor || (hasAnyIndividualEdit && !shp.individualEdit);

  return (
    <div className={`border rounded-2xl overflow-hidden flex flex-col transition-all duration-200 ${
      isUnaffected 
        ? 'bg-neutral-950/70 border-neutral-800/50 opacity-45 grayscale-[35%]' 
        : 'bg-neutral-900/40 border-neutral-800'
    }`}>
      {/* Header */}
      <div className="px-6 py-3 bg-neutral-900/70 flex items-center justify-between border-b border-neutral-800">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white uppercase tracking-tight">{shp.name}</span>
            {isUnaffected && (
              <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-neutral-800 text-neutral-400 border border-neutral-700 uppercase tracking-wider">
                {shp.disableRecolor ? 'Recolor Disabled' : 'Excluded from editing'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4">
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
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-300">
                No Shadows
              </span>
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
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-300">
                Disable Recoloring
              </span>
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
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-500 group-hover:text-neutral-300">
                Individual editing
              </span>
            </label>
          </div>
        </div>

        {/* Animation Frame Controls & Zoom */}
        <div className="flex items-center gap-3">
          {onZoomChange && (
            <ZoomControls zoom={zoom} onZoomChange={onZoomChange} />
          )}
          <span className="text-[10px] font-mono text-neutral-400 bg-black/50 px-2.5 py-1 rounded border border-neutral-800">
            Frame {currentFrame + 1} / {totalFrames}
          </span>
          <div className="flex items-center gap-1 bg-black/60 p-1 rounded-lg border border-neutral-800">
            <button
              type="button"
              onClick={handlePrev}
              title="Previous Frame"
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded transition-colors"
            >
              <SkipBack size={14} />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              title={isPlaying ? 'Pause' : 'Play'}
              className="p-1.5 text-emerald-400 hover:text-emerald-300 hover:bg-neutral-800 rounded transition-colors"
            >
              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              type="button"
              onClick={handleNext}
              title="Next Frame"
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded transition-colors"
            >
              <SkipForward size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Canvas View Box */}
      <div
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`p-8 flex items-center justify-center min-h-[220px] relative overflow-hidden select-none ${
          bgImage ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        style={{
          backgroundImage: bgImage ? `url(${bgImage})` : 'radial-gradient(circle, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: bgImage ? 'auto' : '16px 16px',
          backgroundPosition: bgImage ? `${bgOffsetX}px ${bgOffsetY}px` : 'center',
          backgroundRepeat: bgImage ? 'no-repeat' : 'repeat'
        }}
      >
        <canvas
          ref={canvasRef}
          className="image-pixelated pointer-events-none drop-shadow-md"
          style={{
            width: stageWidth * zoom,
            height: stageHeight * zoom,
            imageRendering: 'pixelated'
          }}
        />
      </div>
    </div>
  );
};
