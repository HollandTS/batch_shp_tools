import React, { useState } from 'react';
import { Palette } from '../types';
import { Pipette, Lasso, X } from 'lucide-react';

interface PaletteSelectorProps {
  palette: Palette | null;
  selected: Set<number>;
  onToggle: (idx: number) => void;
  onClose: () => void;
  onSet: (indices: number[]) => void;
  isPicking: boolean;
  onTogglePicking: () => void;
  isLassoing: boolean;
  onToggleLassoing: () => void;
}

export const PaletteSelector: React.FC<PaletteSelectorProps> = ({
  palette,
  selected,
  onToggle,
  onClose,
  onSet,
  isPicking,
  onTogglePicking,
  isLassoing,
  onToggleLassoing
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<number | null>(null);

  if (!palette) return null;

  const handleMouseDown = (idx: number) => {
    setIsDragging(true);
    setDragStart(idx);
    onToggle(idx);
  };

  const handleMouseEnter = (idx: number) => {
    if (isDragging && dragStart !== null) {
      const startRow = Math.floor(dragStart / 16);
      const startCol = dragStart % 16;
      const currRow = Math.floor(idx / 16);
      const currCol = idx % 16;

      if (startRow === currRow || startCol === currCol) {
        onToggle(idx);
      }
    }
  };

  return (
    <div 
      className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 shadow-2xl w-[320px] max-w-[calc(100vw-2rem)]"
      onMouseUp={() => setIsDragging(false)} 
      onMouseLeave={() => setIsDragging(false)}
    >
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Select Colors</span>
          
          {/* Eyedropper button */}
          <button 
            type="button"
            onClick={(e) => { 
              e.preventDefault(); 
              e.stopPropagation(); 
              onTogglePicking(); 
            }}
            className={`p-1.5 rounded transition-colors flex items-center gap-1 ${
              isPicking 
                ? 'bg-emerald-600 text-white shadow-[0_0_10px_rgba(16,185,129,0.4)]' 
                : 'bg-neutral-800 text-neutral-400 hover:text-white'
            }`}
            title="Eyedropper: Click pixels on the image to capture colors"
          >
            <Pipette className="w-3.5 h-3.5" />
          </button>

          {/* Lasso button next to eyedropper */}
          <button 
            type="button"
            onClick={(e) => { 
              e.preventDefault(); 
              e.stopPropagation(); 
              onToggleLassoing(); 
            }}
            className={`p-1.5 rounded transition-colors flex items-center gap-1 ${
              isLassoing 
                ? 'bg-cyan-600 text-white shadow-[0_0_10px_rgba(6,182,212,0.4)]' 
                : 'bg-neutral-800 text-neutral-400 hover:text-white'
            }`}
            title="Lasso Tool: Drag a loop on the image to capture all contained colors"
          >
            <Lasso className="w-3.5 h-3.5" />
          </button>
        </div>

        <button 
          type="button" 
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }} 
          className="text-neutral-500 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-[repeat(16,1fr)] gap-0.5 border border-neutral-800 p-1 bg-black overflow-hidden">
        {palette.map((color, i) => (
          <div 
            key={i}
            onMouseDown={() => handleMouseDown(i)}
            onMouseEnter={() => handleMouseEnter(i)}
            className={`aspect-square cursor-pointer relative group ${selected.has(i) ? 'ring-2 ring-inset ring-white z-10' : ''}`}
            style={{ backgroundColor: `rgb(${color.r},${color.g},${color.b})` }}
            title={`Index ${i}`}
          >
            {selected.has(i) && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-1 h-1 bg-white rounded-full shadow-sm"></div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex justify-between gap-2">
        <button 
          type="button" 
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSet([]); }} 
          className="flex-1 py-1.5 bg-neutral-800 hover:bg-neutral-700 rounded text-[9px] font-black uppercase tracking-widest text-neutral-400"
        >
          Clear All
        </button>
        <button 
          type="button" 
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }} 
          className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded text-[9px] font-black uppercase tracking-widest text-white"
        >
          Done
        </button>
      </div>
    </div>
  );
};
