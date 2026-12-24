import React from 'react';
import { RecolorState } from '../types';

interface RecolorSlidersProps {
  recolor: RecolorState;
  updateRecolor: (updates: Partial<RecolorState>) => void;
  pushHistory?: () => void;
}

export const RecolorSliders: React.FC<RecolorSlidersProps> = ({ recolor, updateRecolor, pushHistory }) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 lg:gap-6">
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
          <span>Sharpness</span>
          <span className="text-emerald-400">{recolor.sharpness}</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          value={recolor.sharpness}
          onPointerDown={pushHistory}
          onDoubleClick={() => { pushHistory?.(); updateRecolor({ sharpness: 0 }); }}
          onChange={e => updateRecolor({ sharpness: parseInt(e.target.value) })}
          className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
          <span>Hue</span>
          <span className="text-emerald-400">{recolor.hue}°</span>
        </div>
        <input
          type="range"
          min="-180"
          max="180"
          value={recolor.hue}
          onPointerDown={pushHistory}
          onDoubleClick={() => { pushHistory?.(); updateRecolor({ hue: 0 }); }}
          onChange={e => updateRecolor({ hue: parseInt(e.target.value) })}
          className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
          <span>Saturation</span>
          <span className="text-emerald-400">{recolor.saturation}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="200"
          value={recolor.saturation}
          onPointerDown={pushHistory}
          onDoubleClick={() => { pushHistory?.(); updateRecolor({ saturation: 100 }); }}
          onChange={e => updateRecolor({ saturation: parseInt(e.target.value) })}
          className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
          <span>Brightness</span>
          <span className="text-emerald-400">{recolor.brightness}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="200"
          value={recolor.brightness}
          onPointerDown={pushHistory}
          onDoubleClick={() => { pushHistory?.(); updateRecolor({ brightness: 100 }); }}
          onChange={e => updateRecolor({ brightness: parseInt(e.target.value) })}
          className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex justify-between text-[9px] font-black text-neutral-500 uppercase tracking-tighter">
          <span>Contrast</span>
          <span className="text-emerald-400">{recolor.contrast}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="200"
          value={recolor.contrast}
          onPointerDown={pushHistory}
          onDoubleClick={() => { pushHistory?.(); updateRecolor({ contrast: 100 }); }}
          onChange={e => updateRecolor({ contrast: parseInt(e.target.value) })}
          className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
        />
      </div>
    </div>
  );
};
