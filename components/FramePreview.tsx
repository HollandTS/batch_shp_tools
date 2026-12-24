
import React, { useEffect, useRef } from 'react';
import { ShpFrame, Palette } from '../types';

interface FramePreviewProps {
  frame: ShpFrame;
  palette: Palette | null;
  paletteName?: string | null;
  size?: number; // If provided, forces a square container. If omitted, uses natural size.
}

const FramePreview: React.FC<FramePreviewProps> = ({ frame, palette, paletteName, size }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!palette || !canvasRef.current || !frame.originalIndices || frame.originalIndices.length === 0) return;
    
    const canvas = canvasRef.current;
    if (frame.width <= 0 || frame.height <= 0) return;

    canvas.width = frame.width;
    canvas.height = frame.height;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.createImageData(frame.width, frame.height);

    for (let i = 0; i < frame.originalIndices.length; i++) {
      const idx = frame.originalIndices[i];
      if (idx === 0) {
        imgData.data[i * 4 + 3] = 0;
      } else {
        const rgb = palette[idx];
        imgData.data[i * 4] = rgb.r;
        imgData.data[i * 4 + 1] = rgb.g;
        imgData.data[i * 4 + 2] = rgb.b;
        imgData.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }, [frame, palette, paletteName]);

  const style: React.CSSProperties = size 
    ? { width: size, height: size } 
    : { width: frame.width, height: frame.height };

  return (
    <div 
      className={`bg-neutral-950 rounded flex items-center justify-center overflow-hidden border border-neutral-800 transition-all ${!size ? 'shadow-inner' : ''}`}
      style={style}
    >
      <canvas 
        ref={canvasRef}
        className="image-pixelated" 
        style={{ 
          imageRendering: 'pixelated',
          maxWidth: '100%',
          maxHeight: '100%',
          width: size ? 'auto' : frame.width,
          height: size ? 'auto' : frame.height
        }} 
      />
    </div>
  );
};

export default FramePreview;
