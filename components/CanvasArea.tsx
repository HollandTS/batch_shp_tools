
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { EditorState, CanvasItem, Palette, ShpFrame, ShpData } from '../types';
import { findNearestColor } from '../services/paletteService';
import AiChatOverlay from './AiChatOverlay';

interface CanvasAreaProps {
  state: EditorState;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  updateItem: (id: string, updates: Partial<CanvasItem>) => void;
  deleteSelected: () => void;
  bakedLayer: ImageData | null;
  setBakedLayer: (data: ImageData | null) => void;
  onBake: (data: ImageData) => void;
  pushHistory: () => void;
  handleUndo: () => void;
}

interface Rect {
    x: number; y: number; w: number; h: number;
}

const CanvasArea: React.FC<CanvasAreaProps> = ({ 
  state, setState, updateItem, deleteSelected, bakedLayer, setBakedLayer, onBake, pushHistory, handleUndo
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [dragActive, setDragActive] = useState(false);
  const [panning, setPanning] = useState(false);
  const [boxSelect, setBoxSelect] = useState<Rect | null>(null);
  const [dragStarts, setDragStarts] = useState<Map<string, {x: number, y: number}>>(new Map());
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const [lastTrimOffset, setLastTrimOffset] = useState({ x: 0, y: 0 });
  const [lastTrimSize, setLastTrimSize] = useState({ w: 0, h: 0 });
  const pendingAlignedPaste = useRef<boolean>(false);

  // AI State
  const [aiOverlayOpen, setAiOverlayOpen] = useState(false);
  const [capturedAiImage, setCapturedAiImage] = useState<string>('');
  const [capturedAiMeta, setCapturedAiMeta] = useState<Rect>({x: 0, y: 0, w: 0, h: 0});

  const [overlayOpacity, setOverlayOpacity] = useState(100);
  const [overlayMode, setOverlayMode] = useState<'translucent' | 'dissolve'>('translucent');
  const [overlayOffset, setOverlayOffset] = useState({ x: 0, y: 0 });
  const [overlaySize, setOverlaySize] = useState({ w: 0, h: 0 });
  const [removeOriginal, setRemoveOriginal] = useState(false);
  const [paletteView, setPaletteView] = useState(false);
  const [resizeHandle, setResizeHandle] = useState<string | null>(null);

  // Image Adjustments
  const [sharpness, setSharpness] = useState(0);
  const [hue, setHue] = useState(0);
  const [saturation, setSaturation] = useState(100);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);

  // Background Removal
  const [bgRemoveColor, setBgRemoveColor] = useState<{r: number, g: number, b: number} | null>(null);
  const [bgRemoveTolerance, setBgRemoveTolerance] = useState(10);
  const [bgRemoveDesaturate, setBgRemoveDesaturate] = useState(0);
  const [isEyedropperActive, setIsEyedropperActive] = useState(false);

  const frameBuffers = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const scratchCanvas1 = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvas2 = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    // Only cleanup if we have many buffers, and do it efficiently
    if (frameBuffers.current.size > 1000) {
      const activeShpIds = new Set(state.shps.map(s => s.id));
      for (const [key, canvas] of frameBuffers.current.entries()) {
        const shpId = key.split('-')[0];
        if (!activeShpIds.has(shpId)) {
          frameBuffers.current.delete(key);
        }
      }
    }
  }, [state.shps]); // Only run when SHPs change (add/remove)

  const getFrameCanvas = (shp: ShpData, frameIdx: number, frame: ShpFrame, pal: Palette) => {
    if (!frame) return document.createElement('canvas');
    // Include paletteName in key to force re-render when palette changes
    const key = `${shp.id}-${frameIdx}-v${shp.version || 0}-${state.paletteName || 'default'}`;
    if (frameBuffers.current.has(key)) return frameBuffers.current.get(key)!;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, frame.width);
    canvas.height = Math.max(1, frame.height);
    const ctx = canvas.getContext('2d')!;
    if (frame.width <= 0 || frame.height <= 0) return canvas;
    const imgData = ctx.createImageData(frame.width, frame.height);

    for (let i = 0; i < frame.originalIndices.length; i++) {
      const colorIdx = frame.originalIndices[i];
      if (colorIdx === 0) {
        imgData.data[i * 4 + 3] = 0;
      } else {
        const rgb = pal[colorIdx];
        imgData.data[i * 4] = rgb.r;
        imgData.data[i * 4 + 1] = rgb.g;
        imgData.data[i * 4 + 2] = rgb.b;
        imgData.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    frameBuffers.current.set(key, canvas);
    return canvas;
  };

  const drawGrid = (ctx: CanvasRenderingContext2D) => {
    if (!state.showGrid || state.gridSize < 2) return;
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= state.canvasWidth; x += state.gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, state.canvasHeight);
    }
    for (let y = 0; y <= state.canvasHeight; y += state.gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(state.canvasWidth, y);
    }
    ctx.stroke();
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    if (canvas.width !== state.canvasWidth) canvas.width = state.canvasWidth;
    if (canvas.height !== state.canvasHeight) canvas.height = state.canvasHeight;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid(ctx);

    if (!state.palette) return;

    state.items.forEach(item => {
    const shp = state.shps.find(s => s.id === item.shpId);
    if (!shp) return;
    const frame = shp.frames[item.frameIndex];
    if (!frame) return;
    const buffer = getFrameCanvas(shp, item.frameIndex, frame, state.palette!);
    ctx.drawImage(buffer, item.posX, item.posY);

      if (state.selection.includes(item.id)) {
        ctx.strokeStyle = '#3b82f6';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1;
        ctx.strokeRect(item.posX, item.posY, frame.width, frame.height);
        ctx.setLineDash([]);
      }
    });

    if (bakedLayer) {
        // Reuse or create scratch canvases
        if (!scratchCanvas1.current) scratchCanvas1.current = document.createElement('canvas');
        if (!scratchCanvas2.current) scratchCanvas2.current = document.createElement('canvas');
        
        const tempCanvas = scratchCanvas1.current!;
        const sourceCanvas = scratchCanvas2.current!;

        // Preview 'Remove original images'
        if (removeOriginal) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            const ow = overlaySize.w || bakedLayer.width;
            const oh = overlaySize.h || bakedLayer.height;
            ctx.fillRect(overlayOffset.x, overlayOffset.y, ow, oh);
            ctx.restore();
        }

        const ow = overlaySize.w || bakedLayer.width;
        const oh = overlaySize.h || bakedLayer.height;
        
        if (tempCanvas.width !== ow || tempCanvas.height !== oh) {
          tempCanvas.width = ow;
          tempCanvas.height = oh;
        }
        if (sourceCanvas.width !== bakedLayer.width || sourceCanvas.height !== bakedLayer.height) {
          sourceCanvas.width = bakedLayer.width;
          sourceCanvas.height = bakedLayer.height;
        }

        const tempCtx = tempCanvas.getContext('2d')!;
        
        // 1. Apply CSS filters (Hue, Sat, Brightness, Contrast)
        tempCtx.filter = `hue-rotate(${hue}deg) saturate(${saturation}%) brightness(${brightness}%) contrast(${contrast}%)`;
        
        sourceCanvas.getContext('2d')!.putImageData(bakedLayer, 0, 0);
        
        // Draw scaled
        tempCtx.drawImage(sourceCanvas, 0, 0, tempCanvas.width, tempCanvas.height);
        
        let processedData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
        
        // 2. Apply Sharpness (Convolution)
        if (sharpness > 0) {
            const amount = sharpness / 100;
            const kernel = [0, -amount, 0, -amount, 1 + 4 * amount, -amount, 0, -amount, 0];
            const side = 3;
            const halfSide = 1;
            const src = processedData.data;
            const sw = processedData.width;
            const sh = processedData.height;
            const output = new Uint8ClampedArray(src.length);
            for (let y = 0; y < sh; y++) {
                for (let x = 0; x < sw; x++) {
                    const dstOff = (y * sw + x) * 4;
                    let r = 0, g = 0, b = 0;
                    for (let cy = 0; cy < side; cy++) {
                        for (let cx = 0; cx < side; cx++) {
                            const scy = Math.min(sh - 1, Math.max(0, y + cy - halfSide));
                            const scx = Math.min(sw - 1, Math.max(0, x + cx - halfSide));
                            const srcOff = (scy * sw + scx) * 4;
                            const wt = kernel[cy * side + cx];
                            r += src[srcOff] * wt;
                            g += src[srcOff + 1] * wt;
                            b += src[srcOff + 2] * wt;
                        }
                    }
                    output[dstOff] = r;
                    output[dstOff + 1] = g;
                    output[dstOff + 2] = b;
                    output[dstOff + 3] = src[dstOff + 3];
                }
            }
            processedData = new ImageData(output, sw, sh);
        }

        // 3. Apply Background Removal & Dissolve/Opacity
        const finalData = tempCtx.createImageData(processedData.width, processedData.height);
        for (let i = 0; i < processedData.data.length; i += 4) {
            let r = processedData.data[i];
            let g = processedData.data[i+1];
            let b = processedData.data[i+2];
            let a = processedData.data[i+3];
            
            if (a === 0) {
                finalData.data[i+3] = 0;
                continue;
            }

            if (bgRemoveColor) {
                const dr = r - bgRemoveColor.r;
                const dg = g - bgRemoveColor.g;
                const db = b - bgRemoveColor.b;
                const dist = Math.sqrt(dr*dr + dg*dg + db*db);
                const tolerance = bgRemoveTolerance * 2.55; 
                if (dist < tolerance) {
                    a = 0;
                } else if (bgRemoveDesaturate > 0) {
                    const bleedTolerance = (bgRemoveTolerance + bgRemoveDesaturate) * 2.55;
                    if (dist < bleedTolerance) {
                        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
                        const factor = (dist - tolerance) / (bleedTolerance - tolerance);
                        r = gray + (r - gray) * factor;
                        g = gray + (g - gray) * factor;
                        b = gray + (b - gray) * factor;
                    }
                }
            }

            if (a === 0) {
                finalData.data[i+3] = 0;
                continue;
            }

            if (overlayMode === 'dissolve') {
                const x = (i / 4) % processedData.width;
                const y = Math.floor((i / 4) / processedData.width);
                const threshold = (overlayOpacity / 100) * 255;
                const pattern = ((x * 12.9898 + y * 78.233) * 43758.5453) % 1;
                const val = (pattern + 1) % 1 * 255;
                
                if (val < threshold) {
                    finalData.data[i] = r;
                    finalData.data[i+1] = g;
                    finalData.data[i+2] = b;
                    finalData.data[i+3] = 255;
                } else {
                    finalData.data[i+3] = 0;
                }
            } else {
                finalData.data[i] = r;
                finalData.data[i+1] = g;
                finalData.data[i+2] = b;
                finalData.data[i+3] = a * (overlayOpacity / 100);
            }

            // 4. Apply Palette View mapping
            if (paletteView && state.palette) {
                const fr = finalData.data[i];
                const fg = finalData.data[i+1];
                const fb = finalData.data[i+2];
                const fa = finalData.data[i+3];
                
                if (fa > 0) {
                    const nearestIdx = findNearestColor(fr, fg, fb, state.palette);
                    const nearest = state.palette[nearestIdx];
                    finalData.data[i] = nearest.r;
                    finalData.data[i+1] = nearest.g;
                    finalData.data[i+2] = nearest.b;
                }
            }
        }
        
        tempCtx.putImageData(finalData, 0, 0);
        ctx.drawImage(tempCanvas, overlayOffset.x, overlayOffset.y);

        // Draw resize handles
        const ow_final = overlaySize.w || bakedLayer.width;
        const oh_final = overlaySize.h || bakedLayer.height;
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(overlayOffset.x, overlayOffset.y, ow_final, oh_final);
        
        const handleSize = 8 / zoom;
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(overlayOffset.x - handleSize/2, overlayOffset.y - handleSize/2, handleSize, handleSize);
        ctx.fillRect(overlayOffset.x + ow_final - handleSize/2, overlayOffset.y - handleSize/2, handleSize, handleSize);
        ctx.fillRect(overlayOffset.x - handleSize/2, overlayOffset.y + oh_final - handleSize/2, handleSize, handleSize);
        ctx.fillRect(overlayOffset.x + ow_final - handleSize/2, overlayOffset.y + oh_final - handleSize/2, handleSize, handleSize);
    }

    if (boxSelect) {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.8)';
        ctx.fillRect(boxSelect.x, boxSelect.y, boxSelect.w, boxSelect.h);
        ctx.strokeRect(boxSelect.x, boxSelect.y, boxSelect.w, boxSelect.h);
    }
  }, [state.items, state.shps, state.selection, state.palette, bakedLayer, state.canvasWidth, state.canvasHeight, boxSelect, state.showGrid, state.gridSize, overlayOffset, overlayOpacity, overlayMode, sharpness, hue, saturation, brightness, contrast, bgRemoveColor, bgRemoveTolerance, bgRemoveDesaturate, overlaySize, zoom, removeOriginal, paletteView]);

  useEffect(() => {
    draw();
  }, [draw]);

  const handleMouseDown = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;

    if (isEyedropperActive && bakedLayer) {
        const ox = Math.round(x - overlayOffset.x);
        const oy = Math.round(y - overlayOffset.y);
        if (ox >= 0 && ox < bakedLayer.width && oy >= 0 && oy < bakedLayer.height) {
            const idx = (oy * bakedLayer.width + ox) * 4;
            setBgRemoveColor({
                r: bakedLayer.data[idx],
                g: bakedLayer.data[idx + 1],
                b: bakedLayer.data[idx + 2]
            });
            setIsEyedropperActive(false);
        }
        return;
    }

    if (bakedLayer) {
        const ow = overlaySize.w || bakedLayer.width;
        const oh = overlaySize.h || bakedLayer.height;
        const handleSize = 8 / zoom;
        
        // Check handles
        const handles = [
            { id: 'tl', x: overlayOffset.x, y: overlayOffset.y },
            { id: 'tr', x: overlayOffset.x + ow, y: overlayOffset.y },
            { id: 'bl', x: overlayOffset.x, y: overlayOffset.y + oh },
            { id: 'br', x: overlayOffset.x + ow, y: overlayOffset.y + oh }
        ];

        for (const h of handles) {
            if (Math.abs(x - h.x) < handleSize && Math.abs(y - h.y) < handleSize) {
                setResizeHandle(h.id);
                pushHistory();
                return;
            }
        }

        // Check body for dragging
        if (x >= overlayOffset.x && x <= overlayOffset.x + ow &&
            y >= overlayOffset.y && y <= overlayOffset.y + oh) {
            setDragStarts(new Map([['overlay', { x: x - overlayOffset.x, y: y - overlayOffset.y }]]));
            setDragActive(true);
            return;
        }
    }

    if (e.button === 1) {
        setPanning(true);
        return;
    }

    if (e.button !== 0) return;

    const items = [...state.items].sort((a, b) => b.zIndex - a.zIndex);
    let hitId: string | null = null;
    
    for (const item of items) {
      const shp = state.shps.find(s => s.id === item.shpId);
      if (!shp) continue;
      const frame = shp.frames[item.frameIndex];
      if (x >= item.posX && x <= item.posX + frame.width &&
          y >= item.posY && y <= item.posY + frame.height) {
        hitId = item.id;
        break;
      }
    }

    if (hitId) {
      const isSelected = state.selection.includes(hitId);
      let newSelection = [...state.selection];
      
      if (e.shiftKey) {
        if (isSelected) newSelection = newSelection.filter(id => id !== hitId);
        else newSelection.push(hitId!);
      } else {
        if (!isSelected) newSelection = [hitId!];
      }

      setState(p => ({ ...p, selection: newSelection }));
      
      const newStarts = new Map<string, {x: number, y: number}>();
      newSelection.forEach(id => {
        const item = state.items.find(i => i.id === id);
        if (item) newStarts.set(id, { x: x - item.posX, y: y - item.posY });
      });
      setDragStarts(newStarts);
      setDragActive(true);
    } else {
      setBoxSelect({ x, y, w: 0, h: 0 });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (panning) {
        setPan(prev => ({ x: prev.x + e.movementX, y: prev.y + e.movementY }));
        return;
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;

    if (resizeHandle && bakedLayer) {
        const ow = overlaySize.w || bakedLayer.width;
        const oh = overlaySize.h || bakedLayer.height;
        
        if (resizeHandle === 'br') {
            setOverlaySize({ w: Math.max(1, x - overlayOffset.x), h: Math.max(1, y - overlayOffset.y) });
        } else if (resizeHandle === 'tl') {
            const dx = x - overlayOffset.x;
            const dy = y - overlayOffset.y;
            setOverlayOffset({ x, y });
            setOverlaySize({ w: Math.max(1, ow - dx), h: Math.max(1, oh - dy) });
        } else if (resizeHandle === 'tr') {
            const dy = y - overlayOffset.y;
            setOverlayOffset(p => ({ ...p, y }));
            setOverlaySize({ w: Math.max(1, x - overlayOffset.x), h: Math.max(1, oh - dy) });
        } else if (resizeHandle === 'bl') {
            const dx = x - overlayOffset.x;
            setOverlayOffset(p => ({ ...p, x }));
            setOverlaySize({ w: Math.max(1, ow - dx), h: Math.max(1, y - overlayOffset.y) });
        }
        return;
    }

    if (dragActive) {
        const overlayDrag = dragStarts.get('overlay');
        if (overlayDrag && bakedLayer) {
            setOverlayOffset({ x: x - overlayDrag.x, y: y - overlayDrag.y });
            return;
        }

        state.selection.forEach(id => {
            const offset = dragStarts.get(id);
            if (!offset) return;

            let nx = x - offset.x;
            let ny = y - offset.y;

            if (state.showGrid && state.gridSize > 1) {
                nx = Math.round(nx / state.gridSize) * state.gridSize;
                ny = Math.round(ny / state.gridSize) * state.gridSize;
            }
            updateItem(id, { posX: nx, posY: ny });
        });
    } else if (boxSelect) {
        setBoxSelect(prev => prev ? { ...prev, w: x - prev.x, h: y - prev.y } : null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    setResizeHandle(null);
    if (panning) {
        setPanning(false);
        return;
    }

    if (boxSelect) {
        const x1 = Math.min(boxSelect.x, boxSelect.x + boxSelect.w);
        const y1 = Math.min(boxSelect.y, boxSelect.y + boxSelect.h);
        const x2 = Math.max(boxSelect.x, boxSelect.x + boxSelect.w);
        const y2 = Math.max(boxSelect.y, boxSelect.y + boxSelect.h);

        const newHits: string[] = [];
        state.items.forEach(item => {
            const shp = state.shps.find(s => s.id === item.shpId);
            if (shp) {
                const frame = shp.frames[item.frameIndex];
                const ix1 = item.posX;
                const iy1 = item.posY;
                const ix2 = item.posX + frame.width;
                const iy2 = item.posY + frame.height;

                if (!(ix1 > x2 || ix2 < x1 || iy1 > y2 || iy2 < y1)) {
                    newHits.push(item.id);
                }
            }
        });

        setState(p => {
            const finalSelection = e.shiftKey 
                ? Array.from(new Set([...p.selection, ...newHits]))
                : newHits;
            return { ...p, selection: finalSelection };
        });
        setBoxSelect(null);
    }
    setDragActive(false);
  };

  const captureCanvas = useCallback((trimmed: boolean) => {
    if (!state.palette) return null;

    let minX = 0, minY = 0, targetW = state.canvasWidth, targetH = state.canvasHeight;

    if (trimmed) {
      if (state.items.length === 0 && !bakedLayer) return null;
      let maxX = -Infinity, maxY = -Infinity;
      let curMinX = Infinity, curMinY = Infinity;
      
      if (state.items.length > 0) {
        state.items.forEach(item => {
          const shp = state.shps.find(s => s.id === item.shpId);
          if (!shp) return;
          const frame = shp.frames[item.frameIndex];
          curMinX = Math.min(curMinX, item.posX);
          curMinY = Math.min(curMinY, item.posY);
          maxX = Math.max(maxX, item.posX + frame.width);
          maxY = Math.max(maxY, item.posY + frame.height);
        });
      }

      if (bakedLayer) {
        const ox = overlayOffset.x;
        const oy = overlayOffset.y;
        const ow = overlaySize.w || bakedLayer.width;
        const oh = overlaySize.h || bakedLayer.height;
        curMinX = Math.min(curMinX, ox);
        curMinY = Math.min(curMinY, oy);
        maxX = Math.max(maxX, ox + ow);
        maxY = Math.max(maxY, oy + oh);
      }

      if (curMinX === Infinity) return null;
      
      minX = Math.floor(curMinX);
      minY = Math.floor(curMinY);
      targetW = Math.max(1, Math.ceil(maxX - minX));
      targetH = Math.max(1, Math.ceil(maxY - minY));
    }

    const offCanvas = document.createElement('canvas');
    offCanvas.width = targetW;
    offCanvas.height = targetH;
    const offCtx = offCanvas.getContext('2d')!;

    state.items.forEach(item => {
      const shp = state.shps.find(s => s.id === item.shpId);
      if (!shp) return;
      const frame = shp.frames[item.frameIndex];
      const buffer = getFrameCanvas(shp, item.frameIndex, frame, state.palette!);
      offCtx.drawImage(buffer, item.posX - minX, item.posY - minY);
    });

    if (bakedLayer) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = state.canvasWidth;
        tempCanvas.height = state.canvasHeight;
        const tCtx = tempCanvas.getContext('2d')!;
        tCtx.putImageData(bakedLayer, 0, 0);
        offCtx.drawImage(tempCanvas, -minX, -minY);
    }

    return {
        base64: offCanvas.toDataURL('image/png'),
        meta: { x: minX, y: minY, w: targetW, h: targetH }
    };
  }, [state.palette, state.canvasWidth, state.canvasHeight, state.items, state.shps, bakedLayer, overlayOffset, overlaySize, getFrameCanvas]);

  const handleRefreshScreenshot = useCallback(() => {
    const captured = captureCanvas(true);
    if (captured) {
      setCapturedAiImage(captured.base64);
      setCapturedAiMeta(captured.meta);
      setLastTrimOffset({ x: captured.meta.x, y: captured.meta.y });
      setLastTrimSize({ w: captured.meta.w, h: captured.meta.h });
    }
    return captured;
  }, [captureCanvas]);

  const copyCanvas = async (trimmed: boolean = false) => {
    const captured = captureCanvas(trimmed);
    if (!captured) {
        if (trimmed && state.items.length === 0) alert("Canvas is empty.");
        return;
    }

    if (trimmed) {
      setLastTrimOffset({ x: captured.meta.x, y: captured.meta.y });
      setLastTrimSize({ w: captured.meta.w, h: captured.meta.h });
    } else {
      setLastTrimOffset({ x: 0, y: 0 });
      setLastTrimSize({ w: 0, h: 0 });
    }

    try {
        const blob = await (await fetch(captured.base64)).blob();
        const clipItem = new ClipboardItem({ [blob.type]: blob });
        await navigator.clipboard.write([clipItem]);
    } catch (e) {
        console.error("Clipboard copy failed:", e);
        alert("Permission denied. Try using a secure context.");
    }
  };

  const handleAiImage = () => {
    const captured = captureCanvas(true);
    if (!captured) {
        alert("Add some items to the canvas first to edit with AI.");
        return;
    }
    setCapturedAiImage(captured.base64);
    setCapturedAiMeta(captured.meta);
    setLastTrimOffset({ x: captured.meta.x, y: captured.meta.y });
    setLastTrimSize({ w: captured.meta.w, h: captured.meta.h });
    setAiOverlayOpen(true);
  };

  const pasteCanvas = async (aligned: boolean = false) => {
    pendingAlignedPaste.current = aligned;
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        for (const type of item.types) {
          if (type.startsWith('image/')) {
            const blob = await item.getType(type);
            loadOverlayFromBlob(blob, aligned);
          }
        }
      }
    } catch (err) {
      console.warn("Clipboard paste failed:", err);
      fileInputRef.current?.click();
    }
  };

  const loadOverlayFromBlob = useCallback((blob: Blob, aligned: boolean = false) => {
    const img = new Image();
    img.onload = () => {
      let targetW = img.width;
      let targetH = img.height;
      let targetX = 0;
      let targetY = 0;

      if (aligned && lastTrimSize.w > 0 && lastTrimSize.h > 0) {
        // If the pasted image is larger than the area it was copied from, scale it down to fit
        if (img.width > lastTrimSize.w || img.height > lastTrimSize.h) {
          const ratio = Math.min(lastTrimSize.w / img.width, lastTrimSize.h / img.height);
          targetW = img.width * ratio;
          targetH = img.height * ratio;
        }
        targetX = lastTrimOffset.x;
        targetY = lastTrimOffset.y;
      } else {
        // Normal paste: if image is larger than canvas, scale down to fit canvas
        if (img.width > state.canvasWidth || img.height > state.canvasHeight) {
            const ratio = Math.min(state.canvasWidth / img.width, state.canvasHeight / img.height);
            targetW = img.width * ratio;
            targetH = img.height * ratio;
        }
        // Center it
        targetX = (state.canvasWidth - targetW) / 2;
        targetY = (state.canvasHeight - targetH) / 2;
      }

      const offCanvas = document.createElement('canvas');
      offCanvas.width = img.width;
      offCanvas.height = img.height;
      const offCtx = offCanvas.getContext('2d')!;
      offCtx.drawImage(img, 0, 0);
      
      const imgData = offCtx.getImageData(0, 0, offCanvas.width, offCanvas.height);
      setBakedLayer(imgData);
      
      if (imgData.data.length >= 4) {
          setBgRemoveColor({
              r: imgData.data[0],
              g: imgData.data[1],
              b: imgData.data[2]
          });
      }

      setOverlayOffset({ x: targetX, y: targetY });
      setOverlaySize({ w: targetW, h: targetH });
      setOverlayOpacity(50);
      
      setSharpness(0);
      setHue(0);
      setSaturation(100);
      setBrightness(100);
      setContrast(100);
      setBgRemoveTolerance(10);
      setBgRemoveDesaturate(0);
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(blob);
  }, [state.canvasWidth, state.canvasHeight, lastTrimSize, lastTrimOffset]);

  const handleFileOverlay = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
        loadOverlayFromBlob(file, pendingAlignedPaste.current);
        pendingAlignedPaste.current = false;
    }
  };

  const resetView = () => {
      setPan({ x: 0, y: 0 });
      setZoom(1);
  };

  const handleBake = () => {
    if (!bakedLayer) return;
    
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = state.canvasWidth;
    finalCanvas.height = state.canvasHeight;
    const finalCtx = finalCanvas.getContext('2d')!;
    
    // 1. Apply CSS filters
    const filterCanvas = document.createElement('canvas');
    filterCanvas.width = overlaySize.w || bakedLayer.width;
    filterCanvas.height = overlaySize.h || bakedLayer.height;
    const filterCtx = filterCanvas.getContext('2d')!;
    filterCtx.filter = `hue-rotate(${hue}deg) saturate(${saturation}%) brightness(${brightness}%) contrast(${contrast}%)`;
    
    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = bakedLayer.width;
    sourceCanvas.height = bakedLayer.height;
    sourceCanvas.getContext('2d')!.putImageData(bakedLayer, 0, 0);
    filterCtx.drawImage(sourceCanvas, 0, 0, filterCanvas.width, filterCanvas.height);
    
    let processedData = filterCtx.getImageData(0, 0, filterCanvas.width, filterCanvas.height);
    
    // 2. Sharpness
    if (sharpness > 0) {
        const amount = sharpness / 100;
        const kernel = [0, -amount, 0, -amount, 1 + 4 * amount, -amount, 0, -amount, 0];
        const side = 3;
        const halfSide = 1;
        const src = processedData.data;
        const sw = processedData.width;
        const sh = processedData.height;
        const output = new Uint8ClampedArray(src.length);
        for (let y = 0; y < sh; y++) {
            for (let x = 0; x < sw; x++) {
                const dstOff = (y * sw + x) * 4;
                let r = 0, g = 0, b = 0;
                for (let cy = 0; cy < side; cy++) {
                    for (let cx = 0; cx < side; cx++) {
                        const scy = Math.min(sh - 1, Math.max(0, y + cy - halfSide));
                        const scx = Math.min(sw - 1, Math.max(0, x + cx - halfSide));
                        const srcOff = (scy * sw + scx) * 4;
                        const wt = kernel[cy * side + cx];
                        r += src[srcOff] * wt;
                        g += src[srcOff + 1] * wt;
                        b += src[srcOff + 2] * wt;
                    }
                }
                output[dstOff] = r;
                output[dstOff + 1] = g;
                output[dstOff + 2] = b;
                output[dstOff + 3] = src[dstOff + 3];
            }
        }
        processedData = new ImageData(output, sw, sh);
    }

    const processed = finalCtx.createImageData(processedData.width, processedData.height);
    for (let i = 0; i < processedData.data.length; i += 4) {
        let r = processedData.data[i];
        let g = processedData.data[i+1];
        let b = processedData.data[i+2];
        let a = processedData.data[i+3];
        
        if (a === 0) {
            processed.data[i+3] = 0;
            continue;
        }

        if (bgRemoveColor) {
            const dr = r - bgRemoveColor.r;
            const dg = g - bgRemoveColor.g;
            const db = b - bgRemoveColor.b;
            const dist = Math.sqrt(dr*dr + dg*dg + db*db);
            const tolerance = bgRemoveTolerance * 2.55; 
            if (dist < tolerance) {
                a = 0;
            } else if (bgRemoveDesaturate > 0) {
                const bleedTolerance = (bgRemoveTolerance + bgRemoveDesaturate) * 2.55;
                if (dist < bleedTolerance) {
                    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
                    const factor = (dist - tolerance) / (bleedTolerance - tolerance);
                    r = gray + (r - gray) * factor;
                    g = gray + (g - gray) * factor;
                    b = gray + (b - gray) * factor;
                }
            }
        }

        if (a === 0) {
            processed.data[i+3] = 0;
            continue;
        }

        if (overlayMode === 'dissolve') {
            const x = (i / 4) % processedData.width;
            const y = Math.floor((i / 4) / processedData.width);
            const threshold = (overlayOpacity / 100) * 255;
            const pattern = ((x * 12.9898 + y * 78.233) * 43758.5453) % 1;
            const val = (pattern + 1) % 1 * 255;
            
            if (val < threshold) {
                processed.data[i] = r;
                processed.data[i+1] = g;
                processed.data[i+2] = b;
                processed.data[i+3] = 255;
            } else {
                processed.data[i+3] = 0;
            }
        } else {
            processed.data[i] = r;
            processed.data[i+1] = g;
            processed.data[i+2] = b;
            processed.data[i+3] = a * (overlayOpacity / 100);
        }

        if (paletteView && state.palette) {
            const fr = processed.data[i];
            const fg = processed.data[i+1];
            const fb = processed.data[i+2];
            const fa = processed.data[i+3];
            
            if (fa > 0) {
                const nearestIdx = findNearestColor(fr, fg, fb, state.palette);
                const nearest = state.palette[nearestIdx];
                processed.data[i] = nearest.r;
                processed.data[i+1] = nearest.g;
                processed.data[i+2] = nearest.b;
            }
        }
    }
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = processedData.width;
    tempCanvas.height = processedData.height;
    tempCanvas.getContext('2d')!.putImageData(processed, 0, 0);
    
    finalCtx.drawImage(tempCanvas, overlayOffset.x, overlayOffset.y);
    onBake(finalCtx.getImageData(0, 0, state.canvasWidth, state.canvasHeight));
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
            e.preventDefault();
            handleUndo();
        } else if (e.key.toLowerCase() === 'x') {
            deleteSelected();
        } else if (e.key.toLowerCase() === 'a') {
            setState(p => ({ ...p, selection: p.items.map(i => i.id) }));
        } else if (e.key.toLowerCase() === 's' && bakedLayer) {
            // Scale to fit content area or canvas
            pushHistory();
            if (lastTrimSize.w > 0 && lastTrimSize.h > 0) {
                setOverlaySize({ w: lastTrimSize.w, h: lastTrimSize.h });
                setOverlayOffset({ x: lastTrimOffset.x, y: lastTrimOffset.y });
            } else {
                setOverlaySize({ w: state.canvasWidth, h: state.canvasHeight });
                setOverlayOffset({ x: 0, y: 0 });
            }
        }
    };
    const handlePaste = (e: ClipboardEvent) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf('image') !== -1) {
                const blob = items[i].getAsFile();
                if (blob) loadOverlayFromBlob(blob, false);
            }
        }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePaste);
    return () => {
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('paste', handlePaste);
    };
  }, [deleteSelected, setState, handleUndo, bakedLayer, lastTrimSize, lastTrimOffset, state.canvasWidth, state.canvasHeight, pushHistory, loadOverlayFromBlob]);

  return (
    <>
      <div className="p-3 border-b border-neutral-800 bg-neutral-900 flex flex-col gap-3 z-10">
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyCanvas(true); }} className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-xs text-blue-300 font-bold rounded border border-neutral-700 transition-all flex items-center gap-2" title="Copy trimmed image of all canvas items area">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                Copy Canvas Images
            </button>

            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleAiImage(); }}
              className="px-4 py-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-black uppercase tracking-widest rounded shadow-lg transition-all active:scale-95 flex items-center gap-2"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
              AI Image
            </button>

            <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); pasteCanvas(true); }} className="px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-xs text-orange-300 font-bold rounded border border-neutral-700 transition-all flex items-center gap-2" title="Paste overlay exactly where it was copied from">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                Paste Aligned
            </button>
            
            {bakedLayer && (
              <button 
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setBakedLayer(null); }}
                className="px-3 py-1.5 bg-neutral-800 hover:bg-red-900/40 text-red-500 text-xs font-bold rounded border border-neutral-700 transition-all"
                title="Remove the currently visible overlay/baked layer"
              >
                Clear Overlay
              </button>
            )}

            <input 
              ref={fileInputRef} 
              type="file" 
              accept="image/*" 
              className="hidden" 
              onChange={(e) => {
                e.stopPropagation();
                handleFileOverlay(e);
                e.target.value = '';
              }} 
            />
          </div>

          <div className="flex items-center gap-4">
              <span className="text-[10px] text-neutral-500 uppercase tracking-widest font-bold">Hotkeys: [X] Delete | [A] All</span>
              {bakedLayer && (
                  <button 
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleBake(); }}
                      className="px-6 py-1.5 bg-orange-600 hover:bg-orange-500 rounded text-xs font-black text-white shadow-lg shadow-orange-900/20 animate-pulse border border-orange-400/30"
                  >
                      BAKE OVERLAY
                  </button>
              )}
              <div className="flex items-center gap-2 text-neutral-500 text-xs font-mono bg-neutral-800 px-2 py-1 rounded border border-neutral-700">
                  <button type="button" onClick={() => setZoom(Math.max(0.1, zoom - 0.1))} className="hover:text-white px-2">-</button>
                  <button type="button" onClick={resetView} className="hover:text-white px-1 uppercase text-[10px]">{Math.round(zoom * 100)}%</button>
                  <button type="button" onClick={() => setZoom(Math.min(10, zoom + 0.1))} className="hover:text-white px-2">+</button>
              </div>
          </div>
        </div>

        {bakedLayer && (
          <div className="flex flex-col gap-4 bg-neutral-950/50 p-4 rounded-xl border border-neutral-800 animate-in fade-in slide-in-from-top-2 duration-300">
            <div className="flex items-center gap-6">
              <div className="flex flex-col gap-1">
                <span className="text-[9px] uppercase font-black text-neutral-500 tracking-tighter">Overlay Nudge</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => { pushHistory(); setOverlayOffset(p => ({...p, x: p.x - 1})); }} className="w-6 h-6 bg-neutral-800 hover:bg-neutral-700 rounded flex items-center justify-center text-neutral-400 border border-neutral-700">←</button>
                  <div className="flex flex-col gap-1">
                    <button type="button" onClick={() => { pushHistory(); setOverlayOffset(p => ({...p, y: p.y - 1})); }} className="w-6 h-6 bg-neutral-800 hover:bg-neutral-700 rounded flex items-center justify-center text-neutral-400 border border-neutral-700">↑</button>
                    <button type="button" onClick={() => { pushHistory(); setOverlayOffset(p => ({...p, y: p.y + 1})); }} className="w-6 h-6 bg-neutral-800 hover:bg-neutral-700 rounded flex items-center justify-center text-neutral-400 border border-neutral-700">↓</button>
                  </div>
                  <button type="button" onClick={() => { pushHistory(); setOverlayOffset(p => ({...p, x: p.x + 1})); }} className="w-6 h-6 bg-neutral-800 hover:bg-neutral-700 rounded flex items-center justify-center text-neutral-400 border border-neutral-700">→</button>
                  <div className="ml-2 flex flex-col justify-center">
                     <span className="text-[10px] font-mono text-neutral-500">X: {overlayOffset.x}</span>
                     <span className="text-[10px] font-mono text-neutral-500">Y: {overlayOffset.y}</span>
                  </div>
                </div>
              </div>

              <div className="h-8 w-px bg-neutral-800" />

              <div className="flex flex-col gap-1 flex-1 max-w-[120px]">
                <div className="flex justify-between items-center">
                  <span className="text-[9px] uppercase font-black text-neutral-500 tracking-tighter">Transparency</span>
                  <span className="text-[10px] font-mono text-blue-400">{overlayOpacity}%</span>
                </div>
                <input 
                  type="range" min="0" max="100" value={overlayOpacity} 
                  onDoubleClick={() => setOverlayOpacity(100)}
                  onChange={(e) => setOverlayOpacity(parseInt(e.target.value))}
                  className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
              </div>

              <div className="h-8 w-px bg-neutral-800" />

              <div className="flex flex-col gap-1">
                <span className="text-[9px] uppercase font-black text-neutral-500 tracking-tighter">Mode</span>
                <div className="flex gap-3">
                  <label className="flex items-center gap-1.5 cursor-pointer group">
                    <input 
                      type="radio" name="overlayMode" value="translucent" 
                      checked={overlayMode === 'translucent'} 
                      onChange={() => setOverlayMode('translucent')}
                      className="w-3 h-3 bg-neutral-800 border-neutral-700 text-blue-600 focus:ring-0"
                    />
                    <span className={`text-[10px] font-bold uppercase tracking-tight ${overlayMode === 'translucent' ? 'text-blue-400' : 'text-neutral-500 group-hover:text-neutral-400'}`}>Translucent</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer group">
                    <input 
                      type="radio" name="overlayMode" value="dissolve" 
                      checked={overlayMode === 'dissolve'} 
                      onChange={() => setOverlayMode('dissolve')}
                      className="w-3 h-3 bg-neutral-800 border-neutral-700 text-blue-600 focus:ring-0"
                    />
                    <span className={`text-[10px] font-bold uppercase tracking-tight ${overlayMode === 'dissolve' ? 'text-blue-400' : 'text-neutral-500 group-hover:text-neutral-400'}`}>Dissolve</span>
                  </label>
                </div>
              </div>

              <div className="h-8 w-px bg-neutral-800" />

              <div className="flex flex-col gap-1">
                <span className="text-[9px] uppercase font-black text-neutral-500 tracking-tighter">Background Remover</span>
                <div className="flex items-center gap-3">
                  <button 
                    type="button"
                    onClick={() => setIsEyedropperActive(!isEyedropperActive)}
                    className={`p-1.5 rounded border transition-all ${isEyedropperActive ? 'bg-cyan-600 border-cyan-400 text-white' : 'bg-neutral-800 border-neutral-700 text-neutral-400 hover:text-white'}`}
                    title="Pick background color from overlay"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" /></svg>
                  </button>
                  <div 
                    className="w-6 h-6 rounded border border-neutral-700 shadow-inner" 
                    style={{ backgroundColor: bgRemoveColor ? `rgb(${bgRemoveColor.r}, ${bgRemoveColor.g}, ${bgRemoveColor.b})` : 'transparent' }}
                  />
                  <div className="flex flex-col gap-1 min-w-[100px]">
                    <div className="flex justify-between text-[8px] font-bold text-neutral-500 uppercase">
                      <span>Tolerance</span>
                      <span>{bgRemoveTolerance}</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={bgRemoveTolerance} 
                      onChange={(e) => setBgRemoveTolerance(parseInt(e.target.value))}
                      className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                    />
                  </div>
                  <div className="flex flex-col gap-1 min-w-[100px]">
                    <div className="flex justify-between text-[8px] font-bold text-neutral-500 uppercase">
                      <span>Bleed Desat</span>
                      <span>{bgRemoveDesaturate}</span>
                    </div>
                    <input 
                      type="range" min="0" max="100" value={bgRemoveDesaturate} 
                      onChange={(e) => setBgRemoveDesaturate(parseInt(e.target.value))}
                      className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="h-px w-full bg-neutral-800" />

            <div className="grid grid-cols-5 gap-4">
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
                  <span>Sharpness</span>
                  <span className="text-cyan-400">{sharpness}</span>
                </div>
                <input type="range" min="0" max="100" value={sharpness} onDoubleClick={() => setSharpness(0)} onChange={(e) => setSharpness(parseInt(e.target.value))} className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
                  <span>Hue</span>
                  <span className="text-cyan-400">{hue}°</span>
                </div>
                <input type="range" min="-180" max="180" value={hue} onDoubleClick={() => setHue(0)} onChange={(e) => setHue(parseInt(e.target.value))} className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
                  <span>Saturation</span>
                  <span className="text-cyan-400">{saturation}%</span>
                </div>
                <input type="range" min="0" max="200" value={saturation} onDoubleClick={() => setSaturation(100)} onChange={(e) => setSaturation(parseInt(e.target.value))} className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
                  <span>Brightness</span>
                  <span className="text-cyan-400">{brightness}%</span>
                </div>
                <input type="range" min="0" max="200" value={brightness} onDoubleClick={() => setBrightness(100)} onChange={(e) => setBrightness(parseInt(e.target.value))} className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
                  <span>Contrast</span>
                  <span className="text-cyan-400">{contrast}%</span>
                </div>
                <input type="range" min="0" max="200" value={contrast} onDoubleClick={() => setContrast(100)} onChange={(e) => setContrast(parseInt(e.target.value))} className="w-full h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500" />
              </div>
            </div>

            <div className="h-px w-full bg-neutral-800" />

            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input 
                  type="checkbox" 
                  checked={removeOriginal} 
                  onChange={(e) => {
                    pushHistory();
                    const val = e.target.checked;
                    setRemoveOriginal(val);
                    setState(p => ({ 
                        ...p, 
                        useIndex1AsMask: !val,
                        overlayState: { ...p.overlayState!, removeOriginal: val } 
                    }));
                  }}
                  className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-blue-600 focus:ring-0"
                />
                <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 group-hover:text-neutral-200">Remove original images</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer group">
                <input 
                  type="checkbox" 
                  checked={paletteView} 
                  onChange={(e) => {
                    pushHistory();
                    setPaletteView(e.target.checked);
                    setState(p => ({ ...p, overlayState: { ...p.overlayState!, paletteView: e.target.checked } }));
                  }}
                  className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-emerald-600 focus:ring-0"
                />
                <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 group-hover:text-neutral-200">Palette view</span>
              </label>
            </div>
          </div>
        )}
      </div>

      <div 
        ref={containerRef}
        className="flex-1 overflow-hidden relative cursor-crosshair scrollbar-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div 
          className="absolute shadow-2xl checkerboard border border-neutral-800"
          style={{ 
            left: '50%',
            top: '50%',
            transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, 
            transformOrigin: 'center center',
            width: state.canvasWidth,
            height: state.canvasHeight 
          }}
        >
          <canvas 
            ref={canvasRef} 
            width={state.canvasWidth} 
            height={state.canvasHeight}
            className="block image-pixelated"
            style={{ imageRendering: 'pixelated' }}
          />
        </div>
        
        {state.items.length === 0 && !bakedLayer && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20 flex-col gap-4 text-center">
             <p className="text-xl font-light">Canvas Ready</p>
             <p className="text-xs">Left Drag for Box | Mid Drag for Pan | Shift adds to Box Select</p>
          </div>
        )}
      </div>
      
      <div className="absolute bottom-4 right-4 bg-neutral-900/80 backdrop-blur-md px-3 py-1 rounded-full text-[10px] text-neutral-400 border border-neutral-800 z-10 flex gap-4">
        <span>Canvas: {state.canvasWidth}x{state.canvasHeight}</span>
        <span>Selection: {state.selection.length} / {state.items.length}</span>
      </div>

      <AiChatOverlay 
        isOpen={aiOverlayOpen}
        onClose={() => setAiOverlayOpen(false)}
        sourceImage={capturedAiImage}
        originalDimensions={capturedAiMeta}
        canvasWidth={state.canvasWidth}
        canvasHeight={state.canvasHeight}
        onRefreshScreenshot={handleRefreshScreenshot}
        onApply={(data) => {
          setBakedLayer(data);
          setOverlayOffset({ x: 0, y: 0 });
          setOverlayOpacity(50);
        }}
      />
    </>
  );
};

export default CanvasArea;
