
import React from 'react';
import { EditorState } from '../types';

interface ToolbarProps {
  state: EditorState;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  onUndo: () => void;
  onRedo?: () => void;
  canRedo?: boolean;
  onStackGrid: () => void;
  onAlignTop: () => void;
  onAlignLeft: () => void;
  onDistributeH: () => void;
  onDistributeV: () => void;
  onClearCanvas: () => void;
  hasSelection: boolean;
  hasItems: boolean;
  hasBakedLayer?: boolean;
}

const Toolbar: React.FC<ToolbarProps> = ({
  state, setState, onUndo, onRedo, canRedo = false, onStackGrid, onAlignTop, onAlignLeft, onDistributeH, onDistributeV, onClearCanvas,
  hasSelection, hasItems, hasBakedLayer = false
}) => {
  const btnClass = "px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30 disabled:hover:bg-neutral-800 rounded text-[11px] border border-neutral-700 flex items-center gap-2 transition-all active:scale-95";

  return (
    <div className="h-12 border-b border-neutral-800 bg-neutral-900/50 backdrop-blur flex items-center px-4 gap-4 z-30 overflow-x-auto no-scrollbar shrink-0">
      
      <div className="flex items-center gap-2 border-r border-neutral-800 pr-4">
        <button 
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onUndo(); }} 
          disabled={!state.history || state.history.length === 0}
          className="px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-30 rounded text-[11px] border border-neutral-700 flex items-center gap-2 text-neutral-400 transition-all hover:text-white"
          title="Undo (Ctrl+Z)"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" /></svg>
          Undo
        </button>
        {onRedo && (
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRedo(); }} 
            disabled={!canRedo}
            className="px-3 py-1.5 bg-neutral-950 hover:bg-neutral-800 disabled:opacity-30 rounded text-[11px] border border-neutral-700 flex items-center gap-2 text-neutral-400 transition-all hover:text-white"
            title="Redo (Ctrl+Shift+Z / Ctrl+Y)"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 10H11a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" /></svg>
            Redo
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 border-r border-neutral-800 pr-4">
        <span className="text-[10px] uppercase font-bold text-neutral-500 mr-2 tracking-tighter">Layout</span>
        <button 
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onStackGrid(); }} 
          disabled={!hasItems} 
          className={btnClass} 
          title={hasSelection ? "Gridify selection" : "Gridify all items"}
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
          {hasSelection ? 'Grid Selected' : 'Grid All'}
        </button>
      </div>

      <div className="flex items-center gap-1 border-r border-neutral-800 pr-4">
        <span className="text-[10px] uppercase font-bold text-neutral-500 mr-2 tracking-tighter">Snap & Pack</span>
        <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAlignLeft(); }} disabled={!hasSelection} className={btnClass} title="Align left edges and pack vertically">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v16M8 8h8M8 16h8" /></svg>
          Align & Pack Left
        </button>
        <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAlignTop(); }} disabled={!hasSelection} className={btnClass} title="Align top edges and pack horizontally">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4h16M8 8v8M16 8v8" /></svg>
          Align & Pack Top
        </button>
        <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDistributeH(); }} disabled={!hasSelection} className={btnClass} title="Distribute selection horizontally with uniform gaps">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v16M20 4v16M12 4v16" /></svg>
          H-Dist
        </button>
        <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDistributeV(); }} disabled={!hasSelection} className={btnClass} title="Distribute selection vertically with uniform gaps">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4h16M4 20h16M4 12h16" /></svg>
          V-Dist
        </button>
      </div>

      <div className="flex items-center gap-4 border-r border-neutral-800 pr-4">
        <label className="flex items-center gap-2 cursor-pointer select-none" onClick={(e) => e.stopPropagation()}>
          <input 
            type="checkbox" 
            checked={state.showGrid} 
            onChange={e => setState(p => ({ ...p, showGrid: e.target.checked }))}
            className="w-3.5 h-3.5 bg-neutral-800 border-neutral-700 rounded"
          />
          <span className="text-[10px] font-bold uppercase text-neutral-400">Grid Snap</span>
        </label>
        <input 
            type="number" 
            min="1" 
            max="512" 
            value={state.gridSize}
            onChange={e => setState(p => ({ ...p, gridSize: Math.max(1, parseInt(e.target.value) || 1) }))}
            className="w-12 h-6 bg-neutral-800 border border-neutral-700 rounded text-[10px] px-1 font-mono text-center"
        />
      </div>

      <div className="flex-1" />

      <button 
        type="button" 
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClearCanvas(); }} 
        disabled={!hasItems && !hasBakedLayer} 
        className="px-3 py-1.5 text-red-400 hover:text-red-300 hover:bg-red-900/20 disabled:opacity-30 disabled:hover:bg-transparent rounded text-[11px] flex items-center gap-2 transition-colors border border-transparent hover:border-red-900/50 active:scale-95"
        title="Clear all items and overlays from the canvas"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
        Clear All
      </button>
    </div>
  );
};

export default Toolbar;
