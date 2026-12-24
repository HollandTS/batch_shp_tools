
import React, { useState, useEffect, useRef } from 'react';
import { ShpData, Palette } from '../types';
import FramePreview from './FramePreview';

interface ShpAnimPlayerProps {
  shp: ShpData;
  palette: Palette | null;
}

const ShpAnimPlayer: React.FC<ShpAnimPlayerProps> = ({ shp, palette }) => {
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const timerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (isPlaying) {
      timerRef.current = window.setInterval(() => {
        setCurrentFrame(prev => (prev + 1) % shp.frames.length);
      }, 100);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, shp.frames.length]);

  useEffect(() => {
    if (!palette || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const frame = shp.frames[currentFrame];
    const canvas = canvasRef.current;
    
    // Use SHP dimensions for a stable "stage"
    canvas.width = shp.width || 1;
    canvas.height = shp.height || 1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (frame.width > 0 && frame.height > 0) {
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
      
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = frame.width;
      tempCanvas.height = frame.height;
      tempCanvas.getContext('2d')!.putImageData(imgData, 0, 0);

      // Draw exactly at X/Y offset
      ctx.drawImage(tempCanvas, frame.x, frame.y);
    }
  }, [shp, currentFrame, palette]);

  const handleFrameInput = (val: string) => {
    const n = parseInt(val);
    if (!isNaN(n)) {
      setCurrentFrame(Math.min(Math.max(0, n), shp.frames.length - 1));
    }
  };

  return (
    <div className="flex flex-col gap-6 items-center p-6 bg-neutral-950/50 rounded-2xl border border-neutral-800 shadow-inner">
      <div className="relative group bg-[#111] border border-neutral-800 rounded p-4 flex items-center justify-center min-w-[200px] min-h-[200px]">
        <canvas 
          ref={canvasRef} 
          className="max-w-full max-h-full object-contain image-pixelated border border-neutral-800/30 shadow-2xl" 
          style={{ imageRendering: 'pixelated' }}
        />
        <div className="absolute top-2 right-2 bg-black/60 px-2 py-1 rounded text-[10px] font-mono text-cyan-400 border border-cyan-500/20">
          Canvas: {shp.width}x{shp.height} | Frame: {shp.frames[currentFrame].x},{shp.frames[currentFrame].y}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 pt-4 border-t border-neutral-800 w-full">
        <div className="flex bg-neutral-900 rounded-xl p-1 border border-neutral-800">
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setIsPlaying(!isPlaying); }}
            className={`px-4 py-2 rounded-lg transition-all flex items-center gap-2 ${isPlaying ? 'bg-red-600 text-white' : 'bg-green-600 text-white hover:bg-green-500'}`}
          >
            {isPlaying ? (
              <><div className="w-3 h-3 bg-white" /> Stop</>
            ) : (
              <><div className="w-0 h-0 border-t-[6px] border-t-transparent border-l-[10px] border-l-white border-b-[6px] border-b-transparent" /> Play</>
            )}
          </button>
        </div>

        <div className="flex items-center gap-3 bg-neutral-900 rounded-xl px-4 py-2 border border-neutral-800">
          <span className="text-[10px] font-black text-neutral-500 uppercase tracking-widest">Frame</span>
          <input 
            type="number"
            value={currentFrame}
            onChange={(e) => handleFrameInput(e.target.value)}
            className="w-16 bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-xs font-mono text-center text-cyan-400 outline-none focus:border-cyan-500"
          />
          <span className="text-neutral-600 font-bold">/</span>
          <span className="text-xs text-neutral-500 font-mono">{shp.frames.length - 1}</span>
        </div>

        <div className="flex gap-1">
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCurrentFrame(prev => Math.max(0, prev - 1)); }}
            className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-400 border border-neutral-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCurrentFrame(prev => (prev + 1) % shp.frames.length); }}
            className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-400 border border-neutral-700"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ShpAnimPlayer;
