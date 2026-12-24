import React from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';

interface ZoomControlsProps {
  zoom: number;
  onZoomChange: (zoom: number) => void;
}

const ZOOM_PRESETS = [1, 2, 3, 4, 6, 8];

export const ZoomControls: React.FC<ZoomControlsProps> = ({ zoom, onZoomChange }) => {
  const handleZoomIn = () => {
    const idx = ZOOM_PRESETS.findIndex(z => z > zoom);
    if (idx !== -1) {
      onZoomChange(ZOOM_PRESETS[idx]);
    } else {
      onZoomChange(Math.min(16, zoom + 1));
    }
  };

  const handleZoomOut = () => {
    const rev = [...ZOOM_PRESETS].reverse();
    const idx = rev.findIndex(z => z < zoom);
    if (idx !== -1) {
      onZoomChange(rev[idx]);
    } else {
      onZoomChange(Math.max(1, zoom - 1));
    }
  };

  return (
    <div className="flex items-center gap-1.5 bg-neutral-900 border border-neutral-800 rounded-xl px-2.5 py-1 text-xs">
      <span className="text-[10px] font-black uppercase tracking-wider text-neutral-500 mr-1">Zoom</span>
      <button
        type="button"
        onClick={handleZoomOut}
        disabled={zoom <= 1}
        className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 disabled:hover:text-neutral-400 rounded transition-colors"
        title="Zoom Out"
      >
        <ZoomOut size={13} />
      </button>
      <div className="flex items-center gap-1 font-mono text-[11px] font-bold text-cyan-400 min-w-[28px] justify-center">
        {zoom}x
      </div>
      <button
        type="button"
        onClick={handleZoomIn}
        disabled={zoom >= 16}
        className="p-1 text-neutral-400 hover:text-white disabled:opacity-30 disabled:hover:text-neutral-400 rounded transition-colors"
        title="Zoom In"
      >
        <ZoomIn size={13} />
      </button>
      <div className="flex items-center gap-1 ml-1 border-l border-neutral-800 pl-1.5">
        {ZOOM_PRESETS.slice(0, 4).map(preset => (
          <button
            key={preset}
            type="button"
            onClick={() => onZoomChange(preset)}
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
              zoom === preset
                ? 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/40'
                : 'text-neutral-500 hover:text-neutral-300'
            }`}
          >
            {preset}x
          </button>
        ))}
      </div>
    </div>
  );
};
