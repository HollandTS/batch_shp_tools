import React from 'react';
import { OutlineState, RecolorState } from '../types';

interface OutliningControlsProps {
  outline: OutlineState;
  updateOutline: (updates: Partial<OutlineState>) => void;
  updateRecolor: (updates: Partial<RecolorState>) => void;
}

export const DEFAULT_OUTLINE_STATE: OutlineState = {
  enabled: false,
  mode: 'outer',
  colorSource: 'custom',
  customColor: '#000000',
  brightness: 50,
  paletteSnap: true,
  useColorRange: false,
  rangeStart: 0,
  rangeEnd: 255,
  diagonals: true
};

export const OutliningControls: React.FC<OutliningControlsProps> = ({
  outline,
  updateOutline,
}) => {
  return (
    <div className="flex flex-col gap-4 bg-neutral-900/60 p-4 rounded-xl border border-neutral-800">
      {/* Enable Toggle & Primary Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800/80 pb-3">
        <label className="flex items-center gap-2.5 cursor-pointer group">
          <input
            type="checkbox"
            checked={outline.enabled}
            onChange={e => updateOutline({ enabled: e.target.checked })}
            className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-cyan-500 focus:ring-0"
          />
          <span className="text-xs font-black uppercase tracking-wider text-neutral-200 group-hover:text-white">
            Enable 1px Outlining
          </span>
        </label>

        {/* Mode Radio Buttons */}
        <div className="flex items-center gap-1 bg-black/50 p-1 rounded-lg border border-neutral-800">
          <button
            type="button"
            onClick={() => updateOutline({ mode: 'outer' })}
            className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-tight transition-all ${
              outline.mode === 'outer'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Outer Border Expansion
          </button>
          <button
            type="button"
            onClick={() => updateOutline({ mode: 'inner' })}
            className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-tight transition-all ${
              outline.mode === 'inner'
                ? 'bg-cyan-600 text-white shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            Only Darken Existing Outer Pixels
          </button>
        </div>
      </div>

      {/* Grid of Advanced Outlining Sliders and Options */}
      <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 transition-opacity ${!outline.enabled ? 'opacity-40 pointer-events-none' : ''}`}>
        
        {/* Color Source & Palette Harmony */}
        <div className="flex flex-col gap-2 bg-neutral-950/60 p-3 rounded-lg border border-neutral-800">
          <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider">
            Color Source
          </span>
          <div className="grid grid-cols-3 gap-1 bg-black/40 p-1 rounded-lg border border-neutral-800">
            <button
              type="button"
              onClick={() => updateOutline({ colorSource: 'custom' })}
              className={`py-1 text-[9px] font-bold uppercase rounded text-center transition-colors ${
                outline.colorSource === 'custom' ? 'bg-neutral-800 text-white' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Custom
            </button>
            <button
              type="button"
              onClick={() => updateOutline({ colorSource: 'darkened' })}
              className={`py-1 text-[9px] font-bold uppercase rounded text-center transition-colors ${
                outline.colorSource === 'darkened' ? 'bg-neutral-800 text-white' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Darkened
            </button>
            <button
              type="button"
              onClick={() => updateOutline({ colorSource: 'palette' })}
              className={`py-1 text-[9px] font-bold uppercase rounded text-center transition-colors ${
                outline.colorSource === 'palette' ? 'bg-neutral-800 text-white' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Palette
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 mt-1 pt-1 border-t border-neutral-900">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="color"
                value={outline.customColor || '#000000'}
                onChange={e => updateOutline({ customColor: e.target.value })}
                className="w-6 h-6 rounded cursor-pointer border border-neutral-700 bg-transparent"
                disabled={outline.colorSource === 'darkened'}
              />
              <span className="text-[10px] font-mono text-neutral-300 uppercase">
                {outline.customColor}
              </span>
            </label>

            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={outline.paletteSnap}
                onChange={e => updateOutline({ paletteSnap: e.target.checked })}
                className="w-3.5 h-3.5 bg-neutral-800 border-neutral-700 rounded text-emerald-500 focus:ring-0"
              />
              <span className="text-[10px] font-bold uppercase tracking-tight text-emerald-400">
                Palette Harmony
              </span>
            </label>
          </div>
        </div>

        {/* Outline Brightness Slider */}
        <div className="flex flex-col gap-2 bg-neutral-950/60 p-3 rounded-lg border border-neutral-800">
          <div className="flex justify-between text-[10px] font-black text-neutral-400 uppercase tracking-wider">
            <span>Outline Brightness</span>
            <span className="text-cyan-400">{outline.brightness}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="200"
            value={outline.brightness}
            onDoubleClick={() => updateOutline({ brightness: 50 })}
            onChange={e => updateOutline({ brightness: parseInt(e.target.value) })}
            className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 mt-2"
          />
          <div className="flex justify-between text-[8px] font-mono text-neutral-500">
            <span>0% (Black)</span>
            <span>50% (Dark)</span>
            <span>100% (Normal)</span>
          </div>
        </div>

        {/* Range of Colors Filter */}
        <div className="flex flex-col gap-1.5 bg-neutral-950/60 p-3 rounded-lg border border-neutral-800">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={outline.useColorRange}
                onChange={e => updateOutline({ useColorRange: e.target.checked })}
                className="w-3.5 h-3.5 bg-neutral-800 border-neutral-700 rounded text-amber-500 focus:ring-0"
              />
              <span className="text-[10px] font-black text-neutral-300 uppercase tracking-wider">
                Range of Colors Only
              </span>
            </label>
            <span className="text-[9px] font-mono text-amber-400">
              [{outline.rangeStart} .. {outline.rangeEnd}]
            </span>
          </div>

          <div className={`flex flex-col gap-1.5 mt-1 transition-opacity ${!outline.useColorRange ? 'opacity-30 pointer-events-none' : ''}`}>
            <div className="flex items-center gap-2">
              <span className="text-[8px] font-bold text-neutral-500 uppercase w-8">Start</span>
              <input
                type="range"
                min="0"
                max="255"
                value={outline.rangeStart}
                onChange={e => updateOutline({ rangeStart: parseInt(e.target.value) })}
                className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-amber-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[8px] font-bold text-neutral-500 uppercase w-8">End</span>
              <input
                type="range"
                min="0"
                max="255"
                value={outline.rangeEnd}
                onChange={e => updateOutline({ rangeEnd: parseInt(e.target.value) })}
                className="w-full h-1 bg-neutral-800 rounded appearance-none cursor-pointer accent-amber-500"
              />
            </div>
          </div>
        </div>

        {/* Diagonal 8-Way Cornering */}
        <div className="flex flex-col justify-between bg-neutral-950/60 p-3 rounded-lg border border-neutral-800">
          <span className="text-[10px] font-black text-neutral-400 uppercase tracking-wider">
            Border Style
          </span>
          <label className="flex items-center gap-2 cursor-pointer my-auto">
            <input
              type="checkbox"
              checked={outline.diagonals}
              onChange={e => updateOutline({ diagonals: e.target.checked })}
              className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-cyan-500 focus:ring-0"
            />
            <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-300">
              Include Diagonals (8-Way 1px)
            </span>
          </label>
          <span className="text-[8px] text-neutral-500">
            {outline.diagonals ? 'Full 1px outline around corners' : 'Cross 4-way 1px outline'}
          </span>
        </div>

      </div>
    </div>
  );
};
