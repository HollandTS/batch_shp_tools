
import React, { useState } from 'react';
import { ShpData, Palette } from '../types';
import FramePreview from './FramePreview';

interface ShpResourceItemProps {
  shp: ShpData;
  palette: Palette | null;
  paletteName?: string | null;
  onAddItem: (shpId: string, frameIndex: number) => void;
  onAddMultiple: (shpId: string, frameIndices: number[]) => void;
  onPlaceAll: (shpId: string, limit?: number) => void;
  onRemoveFrames: (shpId: string) => void;
  onDelete: (id: string) => void;
  onToggleShadows: (id: string) => void;
  onDownload: (id: string) => void;
}

const ShpResourceItem: React.FC<ShpResourceItemProps> = React.memo(({ 
  shp, palette, paletteName, onAddItem, onAddMultiple, onPlaceAll, onRemoveFrames, onDelete, onToggleShadows, onDownload 
}) => {
  const [expanded, setExpanded] = useState(false);
  const displayLimit = 12;
  const visibleFrames = expanded ? shp.frames : shp.frames.slice(0, displayLimit);

  const toggleFrameSelection = (idx: number, e: React.MouseEvent) => {
    if (e.shiftKey) {
      onAddMultiple(shp.id, [idx]);
    } else {
      onAddItem(shp.id, idx);
    }
  };

  const handlePlaceAll = () => {
    const limit = !shp.hasShadows ? Math.floor(shp.frames.length / 2) : undefined;
    onPlaceAll(shp.id, limit);
  };

  return (
    <div className="bg-neutral-800/50 border border-neutral-800 rounded p-2 overflow-hidden">
      <div className="flex items-center justify-between mb-2 pb-2 border-b border-neutral-700/50">
        <div className="flex flex-col min-w-0">
          <span className="font-mono text-[10px] font-bold text-neutral-400 uppercase tracking-tighter truncate" title={shp.name}>{shp.name}</span>
          <div className="flex items-center gap-2">
            <span className="text-[9px] text-neutral-600">{shp.frames.length} frames</span>
            <label className="flex items-center gap-1 text-[9px] text-neutral-500 cursor-pointer select-none">
                <input 
                    type="checkbox" 
                    checked={!shp.hasShadows} 
                    onChange={() => onToggleShadows(shp.id)}
                    className="w-2.5 h-2.5 bg-neutral-900 border-neutral-700 rounded"
                />
                No Shadows
            </label>
          </div>
        </div>
        <div className="flex gap-1 items-center">
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handlePlaceAll(); }} 
            className="px-1.5 py-1 bg-blue-600/20 hover:bg-blue-600 text-blue-400 hover:text-white rounded text-[9px] font-bold border border-blue-600/30 flex items-center gap-1 transition-all" 
            title={!shp.hasShadows ? "Place all except shadows" : "Place all frames onto canvas"}
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
            {!shp.hasShadows ? 'EXC' : 'ALL'}
          </button>
          
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDownload(shp.id); }} 
            className="p-1 bg-green-900/20 hover:bg-green-600 text-green-400 hover:text-white rounded border border-green-500/30 transition-all" 
            title="Download SHP file"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
          </button>
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRemoveFrames(shp.id); }} 
            className="p-1 hover:bg-neutral-700 rounded text-orange-400" 
            title="Clear frames from canvas"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          </button>
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDelete(shp.id); }} 
            className="p-1 hover:bg-neutral-700 rounded text-red-500" 
            title="Delete resource"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>
      </div>
      
      <div className="grid grid-cols-4 gap-1">
        {visibleFrames.map((frame, idx) => (
          <button 
            key={idx}
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFrameSelection(idx, e); }}
            className="aspect-square bg-neutral-700 hover:bg-blue-600/50 rounded flex flex-col items-center justify-center text-[8px] transition-colors overflow-hidden group border border-transparent hover:border-blue-500 relative"
          >
            <FramePreview frame={frame} palette={palette} paletteName={paletteName} size={24} />
            <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute inset-0 bg-black/60 flex items-center justify-center font-bold text-[10px] pointer-events-none">{idx}</span>
          </button>
        ))}
        {!expanded && shp.frames.length > displayLimit && (
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpanded(true); }}
            className="aspect-square flex items-center justify-center text-[9px] text-blue-400 hover:bg-neutral-700 rounded transition-colors bg-neutral-800 border border-dashed border-neutral-700"
          >
            +{shp.frames.length - displayLimit}
          </button>
        )}
        {expanded && (
           <button 
             type="button"
             onClick={(e) => { e.preventDefault(); e.stopPropagation(); setExpanded(false); }}
             className="col-span-4 py-1 mt-1 text-[9px] text-blue-400 hover:bg-neutral-700 rounded transition-colors text-center font-bold uppercase tracking-widest border border-dashed border-neutral-700/50"
           >
             Hide
           </button>
        )}
      </div>
    </div>
  );
});

export default ShpResourceItem;
