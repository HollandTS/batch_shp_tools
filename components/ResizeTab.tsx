
import React, { useState, useEffect } from 'react';
import { EditorState, ShpData } from '../types';
import { resizeIndexedFrame, ResizeAlgorithm } from '../services/resizeService';
import FramePreview from './FramePreview';
import ShpAnimPlayer from './ShpAnimPlayer';

interface ResizeTabProps {
  state: EditorState;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  onUndo: () => void;
  onRedo?: () => void;
  canRedo?: boolean;
  canUndo?: boolean;
  pushHistory: () => void;
  onDownloadSingle: (id: string) => void;
  onDownloadAll: () => void;
}

type ViewMode = 'frames' | 'anim';

const ResizeTab: React.FC<ResizeTabProps> = ({ 
  state, 
  setState, 
  onUndo, 
  onRedo, 
  canRedo = false, 
  canUndo = true, 
  pushHistory, 
  onDownloadSingle, 
  onDownloadAll 
}) => {
  const [globalPercentage, setGlobalPercentage] = useState(100);
  const [algorithm, setAlgorithm] = useState<ResizeAlgorithm>('high-res');
  const [processing, setProcessing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [easyView, setEasyView] = useState(false);
  
  const [shpViewModes, setShpViewModes] = useState<Record<string, ViewMode>>({});
  const [shpLocalScales, setShpLocalScales] = useState<Record<string, number>>({});
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Auto-clear status messages after macro completion
  useEffect(() => {
    if (statusText && !processing) {
      const timer = setTimeout(() => setStatusText(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [statusText, processing]);

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /**
   * ATOMIC RESAMPLE LOGIC
   * Performs the actual pixel work on a single asset.
   */
  const executeResampleForId = async (shpId: string, scale: number): Promise<void> => {
    console.log(`[ResizeTab] Starting resample for ${shpId} at scale ${scale}`);
    
    if (scale <= 0 || isNaN(scale)) {
        return Promise.resolve();
    }

    // Perform heavy work OUTSIDE of setState
    let updatedShp: ShpData | null = null;
    
    // We need to find the SHP from the current state
    const shp = state.shps.find(s => s.id === shpId);
    if (!shp) return;

    const newWidth = Math.max(1, Math.round(shp.width * scale));
    const newHeight = Math.max(1, Math.round(shp.height * scale));

    if (newWidth > 4000 || newHeight > 4000) {
        return;
    }

    // Batch process frames
    const newFrames = [];
    for (const f of shp.frames) {
      newFrames.push(resizeIndexedFrame(f, scale, algorithm, state.palette));
      // More frequent yield to keep UI responsive and prevent tab crash on large batches
      if (newFrames.length % 10 === 0) await new Promise(r => setTimeout(r, 10));
    }

    updatedShp = {
      ...shp,
      width: newWidth,
      height: newHeight,
      frames: newFrames,
      version: Date.now() + Math.random()
    };

    setState(prev => ({
      ...prev,
      shps: prev.shps.map(s => s.id === shpId ? updatedShp! : s)
    }));
    
    // Short delay to let UI render the change
    await new Promise(r => setTimeout(r, 10));
  };

  /**
   * ATOMIC SHADOW FIX LOGIC
   */
  const executeShadowFixForId = (shpId: string): Promise<void> => {
    console.log(`[ResizeTab] Starting shadow fix for ${shpId}`);
    return new Promise((resolve) => {
      setState(prev => {
        const shp = prev.shps.find(s => s.id === shpId);
        if (!shp) return prev;

        const shadowStart = Math.floor(shp.frames.length / 2);
        const newFrames = shp.frames.map((f, idx) => {
          if (idx < shadowStart) return f;
          const newIndices = new Uint8Array(f.originalIndices);
          for (let i = 0; i < newIndices.length; i++) {
            if (newIndices[i] !== 0) newIndices[i] = 1;
          }
          return { ...f, originalIndices: newIndices };
        });

        const updatedShps = prev.shps.map(s => s.id === shpId ? {
          ...s,
          frames: newFrames,
          version: Date.now() + Math.random()
        } : s);

        return { ...prev, shps: updatedShps };
      });
      setTimeout(() => {
        console.log(`[ResizeTab] Shadow fix done for ${shpId}`);
        resolve();
      }, 100);
    });
  };

  /**
   * MACRO: Apply All
   * Strictly follows the "sync and then press buttons one by one" request.
   */
  const handleApplyAllMacro = async () => {
    console.log("[ResizeTab] Apply All Macro Triggered");
    if (state.shps.length === 0) return;
    const targetScale = globalPercentage;
    
    setProcessing(true);
    setStatusText("Initializing Macro...");
    pushHistory();

    // 1. Sync the individual numeric boxes visually
    console.log("[ResizeTab] Step 1: Syncing individual scale inputs");
    const nextScales: Record<string, number> = {};
    state.shps.forEach(shp => {
      nextScales[shp.id] = targetScale;
    });
    setShpLocalScales(nextScales);

    // Short wait to ensure UI state reflects the sync
    await new Promise(r => setTimeout(r, 200));

    // 2. Click through every SHP sequentially
    const shpList = [...state.shps];
    const scale = targetScale / 100;

    for (let i = 0; i < shpList.length; i++) {
      const shp = shpList[i];
      console.log(`[ResizeTab] Macro Progress: ${i + 1}/${shpList.length} (${shp.name})`);
      setStatusText(`Resampling ${i + 1}/${shpList.length}: ${shp.name}`);
      await executeResampleForId(shp.id, scale);
    }

    setProcessing(false);
    setGlobalPercentage(100);
    setStatusText(`Macro Finished: ${shpList.length} items resampled.`);
    console.log("[ResizeTab] Apply All Macro Completed");
  };

  /**
   * MACRO: Fix Shadows Global
   * Strictly follows the sequential macro request for shadows.
   */
  const handleFixShadowsGlobalMacro = async () => {
    console.log("[ResizeTab] Fix Shadows Global Macro Triggered");
    const targets = state.shps.filter(s => s.hasShadows);
    if (targets.length === 0) {
      console.warn("[ResizeTab] No assets have shadows enabled for fix");
      setStatusText("No assets with shadows enabled.");
      return;
    }

    setProcessing(true);
    setStatusText("Initializing Shadow Macro...");
    pushHistory();

    for (let i = 0; i < targets.length; i++) {
      const shp = targets[i];
      console.log(`[ResizeTab] Macro Progress: ${i + 1}/${targets.length} (${shp.name})`);
      setStatusText(`Fixing Shadows ${i + 1}/${targets.length}: ${shp.name}`);
      await executeShadowFixForId(shp.id);
    }

    setProcessing(false);
    setStatusText(`Macro Finished: ${targets.length} shadow sets normalized.`);
    console.log("[ResizeTab] Fix Shadows Global Macro Completed");
  };

  /**
   * Individual Manual Triggers (Atomic)
   */
  const handleIndividualResample = async (id: string) => {
    const localScale = shpLocalScales[id] || 100;
    if (localScale === 100) return;
    
    setProcessing(true);
    setStatusText("Processing individual resample...");
    pushHistory();
    await executeResampleForId(id, localScale / 100);
    setProcessing(false);
  };

  const handleIndividualShadowFix = async (id: string) => {
    setProcessing(true);
    setStatusText("Processing individual shadow fix...");
    pushHistory();
    await executeShadowFixForId(id);
    setProcessing(false);
  };

  return (
    <div className="flex-1 flex flex-col bg-[#080808] overflow-hidden relative">
      {/* MACRO PROGRESS OVERLAY */}
      {processing && (
        <div className="absolute inset-0 z-[100] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center">
          <div className="w-16 h-16 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mb-6 shadow-[0_0_20px_rgba(6,182,212,0.3)]"></div>
          <h2 className="text-xl font-black text-white uppercase tracking-[0.3em] mb-2">Macro in Progress</h2>
          <p className="text-cyan-400 font-mono text-sm uppercase tracking-widest animate-pulse px-4 text-center">
            {statusText || "Sequencing tasks..."}
          </p>
        </div>
      )}

      {/* TOP TOOLBAR */}
      <div className="p-4 border-b border-neutral-800 bg-neutral-950 flex flex-col lg:flex-row lg:items-center justify-between shadow-2xl z-10 gap-4">
        <div className="flex items-center gap-6 lg:gap-8 overflow-x-auto no-scrollbar pb-2 lg:pb-0">
          <div className="flex flex-col shrink-0">
            <span className="text-[10px] uppercase font-black text-neutral-500 mb-1 tracking-widest">Macro Scale</span>
            <div className="flex bg-neutral-900 border border-neutral-800 rounded-lg p-1 overflow-hidden">
              <input 
                type="number" 
                value={globalPercentage} 
                onChange={(e) => setGlobalPercentage(parseInt(e.target.value) || 0)}
                className="w-14 bg-transparent px-2 py-1 text-sm font-mono text-cyan-400 outline-none"
              />
              <button 
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleApplyAllMacro(); }}
                disabled={processing || state.shps.length === 0}
                className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:bg-neutral-800 disabled:text-neutral-600 rounded-md text-[10px] font-black uppercase tracking-widest text-white transition-all active:scale-95 shrink-0"
              >
                Apply
              </button>
            </div>
          </div>

          <div className="flex flex-col shrink-0">
            <span className="text-[10px] uppercase font-black text-neutral-500 mb-1 tracking-widest">Macro Shadows</span>
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleFixShadowsGlobalMacro(); }}
              disabled={processing || state.shps.length === 0}
              className="px-4 py-2.5 bg-orange-600/20 hover:bg-orange-600 text-orange-400 hover:text-white border border-orange-500/30 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shrink-0 whitespace-nowrap"
            >
              Fix Shadows
            </button>
          </div>

          <div className="flex flex-col shrink-0">
            <span className="text-[10px] uppercase font-black text-neutral-500 mb-1 tracking-widest">Interpolation</span>
            <select 
              value={algorithm} 
              onChange={(e) => setAlgorithm(e.target.value as ResizeAlgorithm)}
              className="bg-neutral-900 border border-neutral-800 rounded-lg px-3 py-1.5 text-xs font-bold text-neutral-300 outline-none h-10 cursor-pointer"
            >
              <option value="high-res">Lanczos</option>
              <option value="smooth">Smooth</option>
              <option value="nearest">Nearest</option>
            </select>
          </div>

          <label className="flex items-center gap-3 cursor-pointer mt-auto mb-1 group shrink-0">
             <input type="checkbox" checked={easyView} onChange={(e) => setEasyView(e.target.checked)} className="sr-only" />
             <div className={`w-10 h-5 rounded-full transition-colors relative ${easyView ? 'bg-cyan-600' : 'bg-neutral-800'}`}>
                <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${easyView ? 'translate-x-5' : ''}`}></div>
             </div>
             <span className={`text-[10px] uppercase font-black tracking-widest transition-colors ${easyView ? 'text-cyan-400' : 'text-neutral-500'} hidden sm:inline`}>Compact</span>
          </label>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar shrink-0">
          {statusText && !processing && (
            <div className="px-3 py-2 bg-green-900/10 text-green-400 text-[10px] font-black uppercase tracking-widest border border-green-500/20 rounded-lg whitespace-nowrap">
              {statusText}
            </div>
          )}
          <button 
            type="button" 
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onUndo(); }} 
            disabled={canUndo === false}
            className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 rounded-lg text-xs font-black text-blue-400 border border-neutral-800 uppercase tracking-widest active:scale-95"
          >
            Undo
          </button>
          {onRedo && (
            <button 
              type="button" 
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRedo(); }} 
              disabled={canRedo === false}
              className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 rounded-lg text-xs font-black text-blue-400 border border-neutral-800 uppercase tracking-widest active:scale-95"
            >
              Redo
            </button>
          )}
          <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDownloadAll(); }} className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-xs font-black text-white border border-neutral-700 uppercase tracking-widest whitespace-nowrap">Zip All</button>
        </div>
      </div>

      {/* ASSET SCROLL LIST */}
      <div className="flex-1 overflow-y-auto p-8 space-y-12 custom-scrollbar bg-[#0a0a0a]">
        {state.shps.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center opacity-20">
             <svg className="w-32 h-32 mb-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="0.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
             <p className="text-2xl font-black uppercase tracking-[0.4em] text-neutral-200">No Assets Loaded</p>
          </div>
        ) : (
          state.shps.map(shp => {
            const isExpanded = expandedIds.has(shp.id);
            const mode = shpViewModes[shp.id] || 'frames';
            const localScale = shpLocalScales[shp.id] || 100;

            return (
              <div key={`${shp.id}-v${shp.version || 0}`} className="bg-neutral-900/30 border border-neutral-800 rounded-3xl overflow-hidden shadow-xl hover:border-neutral-700 transition-colors">
                <div className="px-8 py-5 flex items-center justify-between border-b border-neutral-800 bg-neutral-900/60 backdrop-blur-xl">
                  <div className="flex items-center gap-10">
                    <div className="flex flex-col">
                      <h4 className="font-mono text-sm font-black text-white uppercase truncate max-w-[240px] tracking-tight">{shp.name}</h4>
                      <div className="flex items-center gap-3 mt-1">
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded border ${shp.hasShadows ? 'text-orange-400 bg-orange-950/30 border-orange-500/20' : 'text-neutral-500 border-neutral-800'}`}>
                            {shp.hasShadows ? 'SHADOWS' : 'NO SHADOWS'}
                        </span>
                        <span className="text-[10px] text-neutral-600 font-mono">{shp.width}x{shp.height}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 bg-neutral-950 p-1.5 rounded-xl border border-neutral-800">
                      <div className="flex flex-col items-center px-2">
                        <span className="text-[8px] font-black text-neutral-600 uppercase">Scale %</span>
                        <input 
                            type="number" 
                            value={localScale} 
                            onChange={(e) => setShpLocalScales(prev => ({...prev, [shp.id]: parseInt(e.target.value) || 0}))}
                            className="w-14 bg-transparent text-xs text-center text-cyan-400 font-mono outline-none"
                        />
                      </div>
                      <button 
                        type="button"
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleIndividualResample(shp.id); }}
                        disabled={localScale === 100 || processing}
                        className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-20 rounded-lg text-[10px] font-black text-white uppercase tracking-widest"
                      >
                        Resample
                      </button>
                    </div>

                    {shp.hasShadows && (
                      <button 
                        type="button"
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleIndividualShadowFix(shp.id); }}
                        disabled={processing}
                        className="px-4 py-2 bg-orange-600/10 hover:bg-orange-600 text-orange-400 hover:text-white border border-orange-500/20 rounded-lg text-[10px] font-black uppercase tracking-widest"
                      >
                        Fix Shadows
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <button 
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDownloadSingle(shp.id); }}
                      className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white rounded-lg text-[10px] font-black uppercase tracking-widest"
                    >
                      Export
                    </button>

                    <div className="flex bg-neutral-950 rounded-xl border border-neutral-800 p-1">
                      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShpViewModes(p => ({...p, [shp.id]: 'frames'})); }} className={`px-4 py-1.5 text-[9px] font-black rounded-lg transition-all ${mode === 'frames' ? 'bg-cyan-600 text-white shadow-lg' : 'text-neutral-500'}`}>GRID</button>
                      <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShpViewModes(p => ({...p, [shp.id]: 'anim'})); }} className={`px-4 py-1.5 text-[9px] font-black rounded-lg transition-all ${mode === 'anim' ? 'bg-cyan-600 text-white shadow-lg' : 'text-neutral-500'}`}>ANIM</button>
                    </div>
                    
                    <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleExpand(shp.id); }} className="p-2 text-neutral-500 hover:text-white transition-all">
                      <svg className={`w-6 h-6 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" /></svg>
                    </button>
                  </div>
                </div>

                <div className="p-10">
                  {mode === 'frames' ? (
                    <div className={easyView ? "grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-3" : "flex flex-wrap gap-6"}>
                      {(isExpanded ? shp.frames : shp.frames.slice(0, 24)).map((f, i) => (
                        <div key={i} className="flex flex-col items-center group relative">
                          <FramePreview frame={f} palette={state.palette} size={easyView ? 80 : undefined} />
                          {!easyView && (
                            <div className="absolute -bottom-2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/90 px-2 py-1 rounded text-[9px] font-mono text-cyan-400 z-10 border border-cyan-500/20">
                              {f.width}x{f.height}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <ShpAnimPlayer shp={shp} palette={state.palette} />
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ResizeTab;
