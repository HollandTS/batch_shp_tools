
import React, { useState, useMemo } from 'react';
import { EditorState, ShpData, Palette, RGB } from '../types';
import { GifWriter } from 'omggif';
import { Download, Play, Pause, Film } from 'lucide-react';

interface GifTabProps {
  state: EditorState;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
}

const GifTab: React.FC<GifTabProps> = ({ state, setState }) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [delay, setDelay] = useState(10); // 100ms
  const [isGenerating, setIsGenerating] = useState(false);
  const [includeShadows, setIncludeShadows] = useState(false);

  const toggleShp = (id: string) => {
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  const toggleAll = () => {
    if (selectedIds.size === state.shps.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(state.shps.map(s => s.id)));
    }
  };

  const generateGif = async (shp: ShpData) => {
    if (!state.palette) return;

    setIsGenerating(true);
    try {
      const frames = includeShadows ? shp.frames : shp.frames.slice(0, Math.floor(shp.frames.length / (shp.hasShadows ? 2 : 1)));
      
      if (frames.length === 0) {
        throw new Error("No frames found to convert. Check if 'No Shadows' is hiding everything.");
      }

      const buffer = new Uint8Array(shp.width * shp.height * frames.length + 1024 * 1024); // Generous buffer
      const gifPalette: number[] = state.palette.map(color => (color.r << 16) | (color.g << 8) | color.b);

      const writer = new GifWriter(buffer, shp.width, shp.height, { loop: 0, palette: gifPalette });
      
      for (const frame of frames) {
        // Yield to allow UI updates
        await new Promise(resolve => setTimeout(resolve, 0));

        const indices = new Uint8Array(shp.width * shp.height);
        indices.fill(0); // Transparent background (assuming index 0 in palette is what we want)

        for (let y = 0; y < frame.height; y++) {
          for (let x = 0; x < frame.width; x++) {
            const srcIdx = y * frame.width + x;
            const destX = x + frame.x;
            const destY = y + frame.y;
            
            if (destX >= 0 && destX < shp.width && destY >= 0 && destY < shp.height) {
              indices[destY * shp.width + destX] = frame.originalIndices[srcIdx];
            }
          }
        }

        writer.addFrame(0, 0, shp.width, shp.height, indices as any, {
          delay: delay,
          transparent: 0,
          disposal: 2 // Restore to background color - fixes ghosting/artifacts
        });
      }

      const movieLength = writer.end();
      const movie = buffer.slice(0, movieLength);
      const blob = new Blob([movie], { type: 'image/gif' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${shp.name.split('.')[0]}.gif`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("GIF Generation failed:", err);
      alert("Failed to generate GIF. Error: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsGenerating(false);
    }
  };

  const generateAll = async () => {
    const selected = state.shps.filter(s => selectedIds.has(s.id));
    for (const shp of selected) {
      if (shp.width <= 0 || shp.height <= 0) {
        console.warn(`[GifTab] Skipping ${shp.name} due to invalid dimensions: ${shp.width}x${shp.height}`);
        continue;
      }
      await generateGif(shp);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0a0a0a] overflow-hidden">
      <div className="p-4 lg:p-6 border-b border-neutral-800 flex flex-col lg:flex-row lg:items-center justify-between bg-neutral-900/50 gap-4">
        <div className="flex items-center gap-4">
          <div className="bg-purple-500/10 p-2 rounded-lg border border-purple-500/20">
            <Film className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white uppercase tracking-[0.2em]">GIF Converter</h2>
            <p className="text-[10px] text-neutral-500 uppercase font-bold tracking-widest mt-0.5">Batch animate SHP assets</p>
          </div>
        </div>

        <div className="flex items-center gap-2 lg:gap-6 overflow-x-auto no-scrollbar pb-2 lg:pb-0">
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleAll(); }}
            className="text-[10px] font-black text-neutral-500 hover:text-white uppercase tracking-widest border border-neutral-800 px-3 py-2 rounded-lg transition-colors shrink-0"
          >
            {selectedIds.size === state.shps.length ? 'Deselect All' : 'Select All'}
          </button>

          <div className="flex flex-col gap-1 shrink-0">
            <span className="text-[9px] font-black text-neutral-500 uppercase">Frame Delay (10ms units)</span>
            <input 
              type="number" 
              value={delay} 
              onChange={e => setDelay(parseInt(e.target.value) || 1)}
              className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs text-white w-20 focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="flex items-center gap-3 bg-neutral-800/50 p-2 rounded-lg border border-neutral-800 shrink-0">
            <label className="flex items-center gap-2 cursor-pointer group" onClick={(e) => e.stopPropagation()}>
              <input 
                type="checkbox" 
                checked={includeShadows} 
                onChange={e => setIncludeShadows(e.target.checked)}
                className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-purple-600 focus:ring-0" 
              />
              <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 group-hover:text-neutral-200">Shadows</span>
            </label>
          </div>

          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); generateAll(); }}
            disabled={isGenerating || selectedIds.size === 0}
            className="px-4 lg:px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-30 disabled:hover:bg-purple-600 rounded-lg text-xs font-black text-white uppercase tracking-widest transition-all shadow-lg shadow-purple-900/20 flex items-center gap-2 shrink-0"
          >
            <Download className="w-4 h-4" />
            <span className="hidden lg:inline">Generate selected</span> ({selectedIds.size})
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
        {state.shps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-neutral-600 gap-4">
            <Film className="w-16 h-16 opacity-10" />
            <p className="text-xs font-bold uppercase tracking-[0.2em]">No SHPs loaded</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {state.shps.map(shp => (
              <div 
                key={shp.id}
                onClick={() => toggleShp(shp.id)}
                className={`group relative p-4 rounded-xl border transition-all cursor-pointer ${selectedIds.has(shp.id) ? 'bg-purple-500/5 border-purple-500/50 shadow-lg shadow-purple-900/10' : 'bg-neutral-900/40 border-neutral-800 hover:border-neutral-700'}`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-black text-white uppercase tracking-tight truncate max-w-[150px]">{shp.name}</span>
                    <span className="text-[9px] font-mono text-neutral-500 uppercase">{shp.width}x{shp.height} | {shp.frames.length} Frames</span>
                  </div>
                  <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${selectedIds.has(shp.id) ? 'bg-purple-500 border-purple-400' : 'bg-neutral-800 border-neutral-700'}`}>
                    {selectedIds.has(shp.id) && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                  </div>
                </div>

                <div className="aspect-square bg-neutral-950/50 rounded-lg border border-neutral-800/50 flex items-center justify-center overflow-hidden relative">
                   <ShpPreviewIcon shp={shp} palette={state.palette} />
                   <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                      <Film className="w-8 h-8 text-purple-400" />
                   </div>
                </div>

                <button 
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    generateGif(shp);
                  }}
                  className="mt-4 w-full py-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[10px] font-black uppercase tracking-widest text-neutral-400 hover:text-purple-400 transition-colors border border-neutral-700/50"
                >
                  Quick Convert
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const ShpPreviewIcon: React.FC<{ shp: ShpData, palette: Palette | null }> = ({ shp, palette }) => {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    if (!palette || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;

    const frame = shp.frames[0];
    const canvas = canvasRef.current;
    canvas.width = shp.width;
    canvas.height = shp.height;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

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

    ctx.drawImage(tempCanvas, frame.x, frame.y);
  }, [shp, palette]);

  return (
    <canvas 
      ref={canvasRef} 
      className="max-w-full max-h-full object-contain image-pixelated"
      style={{ imageRendering: 'pixelated' }}
    />
  );
};

export default GifTab;
