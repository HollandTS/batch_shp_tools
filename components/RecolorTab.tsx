import React, { useState, useEffect, useMemo } from 'react';
import { EditorState, ShpData, Palette } from '../types';
import { findNearestColor } from '../services/paletteService';
import { applyOutline } from '../services/outlineService';
import { IngameShpView } from './IngameShpView';
import { RecolorSliders } from './RecolorSliders';
import { OutliningControls, DEFAULT_OUTLINE_STATE } from './OutliningControls';
import { ZoomControls } from './ZoomControls';
import { PaletteSelector } from './PaletteSelector';
import { RecolorShpRow } from './RecolorShpRow';
import { SelectedColorChip } from './SelectedColorChip';
import { Image as ImageIcon, X } from 'lucide-react';

interface RecolorTabProps {
  state: EditorState;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  onUndo: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  pushHistory: () => void;
}

const RecolorTab: React.FC<RecolorTabProps> = ({ 
  state, 
  setState, 
  onUndo, 
  onRedo, 
  canUndo = true, 
  canRedo = false, 
  pushHistory 
}) => {
  const recolor = {
    sharpness: 0,
    hue: 0,
    saturation: 100,
    brightness: 100,
    contrast: 100,
    paletteView: false,
    reducedView: false,
    zoom: 2,
    activeTab: 'recolor' as 'recolor' | 'outlining',
    outline: DEFAULT_OUTLINE_STATE,
    ignoredColors: [],
    selectiveColors: [],
    ...(state.recolorState || {})
  };

  const [processing, setProcessing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const [activeMenu, setActiveMenu] = useState<'ignore' | 'selective' | null>(null);
  const [isPickingColor, setIsPickingColor] = useState(false);
  const [isLassoing, setIsLassoing] = useState(false);

  const ignoredColorsSet = useMemo(() => new Set(recolor.ignoredColors), [recolor.ignoredColors]);
  const selectiveColorsSet = useMemo(() => new Set(recolor.selectiveColors), [recolor.selectiveColors]);

  const hasAnyIndividualEdit = useMemo(() => state.shps.some(s => s.individualEdit), [state.shps]);
  const affectedCount = useMemo(() => {
    if (!hasAnyIndividualEdit) return state.shps.filter(s => !s.disableRecolor).length;
    return state.shps.filter(s => s.individualEdit && !s.disableRecolor).length;
  }, [state.shps, hasAnyIndividualEdit]);

  const updateRecolor = (updates: Partial<typeof recolor>) => {
    setState(prev => ({
      ...prev,
      recolorState: {
        ...(prev.recolorState || recolor),
        ...updates
      }
    }));
  };

  useEffect(() => {
    if (statusText && !processing) {
      const timer = setTimeout(() => setStatusText(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [statusText, processing]);

  const applyRecolorToShp = (shp: ShpData, palette: Palette | null): ShpData => {
    // If unaffected, leave unchanged
    const isUnaffected = !!shp.disableRecolor || (hasAnyIndividualEdit && !shp.individualEdit);
    if (isUnaffected) return shp;

    const outlineState = recolor.outline;

    const newFrames = shp.frames.map(frame => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, frame.width);
      canvas.height = Math.max(1, frame.height);
      const ctx = canvas.getContext('2d')!;
      if (frame.width <= 0 || frame.height <= 0) return frame;

      // Draw original indexed frame to canvas
      const imgData = ctx.createImageData(frame.width, frame.height);
      for (let i = 0; i < frame.originalIndices.length; i++) {
        const palIdx = frame.originalIndices[i];
        const outIdx = i * 4;
        if (palIdx === 0) {
          imgData.data[outIdx + 3] = 0;
        } else {
          const rgb = palette ? palette[palIdx] : { r: 0, g: 0, b: 0 };
          imgData.data[outIdx] = rgb ? rgb.r : 0;
          imgData.data[outIdx + 1] = rgb ? rgb.g : 0;
          imgData.data[outIdx + 2] = rgb ? rgb.b : 0;
          imgData.data[outIdx + 3] = 255;
        }
      }

      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = frame.width;
      tempCanvas.height = frame.height;
      const tempCtx = tempCanvas.getContext('2d')!;
      tempCtx.putImageData(imgData, 0, 0);

      // Apply CSS Filters
      const filterCanvas = document.createElement('canvas');
      filterCanvas.width = frame.width;
      filterCanvas.height = frame.height;
      const filterCtx = filterCanvas.getContext('2d')!;
      filterCtx.filter = `hue-rotate(${recolor.hue}deg) saturate(${recolor.saturation}%) brightness(${recolor.brightness}%) contrast(${recolor.contrast}%)`;
      filterCtx.drawImage(tempCanvas, 0, 0);

      let processedData = filterCtx.getImageData(0, 0, frame.width, frame.height);

      // Sharpness Convolution
      if (recolor.sharpness > 0) {
        const amount = recolor.sharpness / 100;
        const weights = [
          0, -amount, 0,
          -amount, 1 + 4 * amount, -amount,
          0, -amount, 0
        ];
        const side = 3;
        const halfSide = 1;
        const src = processedData.data;
        const sw = frame.width;
        const sh = frame.height;
        const output = ctx.createImageData(sw, sh);
        const dst = output.data;

        for (let y = 0; y < sh; y++) {
          for (let x = 0; x < sw; x++) {
            const dstOff = (y * sw + x) * 4;
            let r = 0, g = 0, b = 0;

            if (src[dstOff + 3] === 0) {
              dst[dstOff + 3] = 0;
              continue;
            }

            for (let cy = 0; cy < side; cy++) {
              for (let cx = 0; cx < side; cx++) {
                const scy = y + cy - halfSide;
                const scx = x + cx - halfSide;
                if (scy >= 0 && scy < sh && scx >= 0 && scx < sw) {
                  const srcOff = (scy * sw + scx) * 4;
                  const wt = weights[cy * side + cx];
                  r += src[srcOff] * wt;
                  g += src[srcOff + 1] * wt;
                  b += src[srcOff + 2] * wt;
                }
              }
            }
            dst[dstOff] = Math.min(255, Math.max(0, r));
            dst[dstOff + 1] = Math.min(255, Math.max(0, g));
            dst[dstOff + 2] = Math.min(255, Math.max(0, b));
            dst[dstOff + 3] = src[dstOff + 3];
          }
        }
        processedData = output;
      }

      if (outlineState?.enabled && palette) {
        processedData = applyOutline(processedData, frame.originalIndices, palette, outlineState);
      }

      // Merge back respecting ignored and selective colors
      const finalIndices = new Uint8Array(frame.originalIndices.length);
      const rgbCache = new Map<number, number>();

      for (let i = 0; i < frame.originalIndices.length; i++) {
        const origIdx = frame.originalIndices[i];
        const pIdx = i * 4;
        const a = processedData.data[pIdx + 3];

        if (origIdx === 0 && a === 0) {
          finalIndices[i] = 0;
          continue;
        }

        const isIgnored = ignoredColorsSet.has(origIdx);
        const isSelective = selectiveColorsSet.size > 0 && !selectiveColorsSet.has(origIdx);

        if (origIdx !== 0 && (isIgnored || isSelective) && (!outlineState?.enabled || outlineState.mode !== 'outer')) {
          finalIndices[i] = origIdx;
        } else {
          const r = processedData.data[pIdx];
          const g = processedData.data[pIdx + 1];
          const b = processedData.data[pIdx + 2];

          if (a === 0) {
            finalIndices[i] = 0;
          } else {
            const key = (r << 16) | (g << 8) | b;
            let matched = rgbCache.get(key);
            if (matched === undefined && palette) {
              matched = findNearestColor(r, g, b, palette);
              rgbCache.set(key, matched);
            }
            finalIndices[i] = matched !== undefined ? matched : origIdx;
          }
        }
      }

      return {
        ...frame,
        originalIndices: finalIndices
      };
    });

    return {
      ...shp,
      frames: newFrames,
      version: Date.now() + Math.random()
    };
  };

  const handleApplyAll = () => {
    pushHistory();
    setProcessing(true);
    setStatusText("Applying recolor to sprites...");

    setTimeout(() => {
      try {
        const updatedShps = state.shps.map(shp => applyRecolorToShp(shp, state.palette));
        setState(prev => ({ ...prev, shps: updatedShps }));
        setStatusText("Recolor applied successfully.");
      } catch (err) {
        console.error("Recolor apply failed:", err);
        setStatusText("Error applying recolor.");
      } finally {
        setProcessing(false);
      }
    }, 50);
  };

  // Toggle color in palette selector popup
  const toggleColor = (index: number, type: 'ignore' | 'selective') => {
    const current = type === 'ignore' ? recolor.ignoredColors : recolor.selectiveColors;
    const exists = current.includes(index);
    const updated = exists ? current.filter((i: number) => i !== index) : [...current, index];
    if (type === 'ignore') updateRecolor({ ignoredColors: updated });
    else updateRecolor({ selectiveColors: updated });
  };

  // Add color from image (never remove if clicked again)
  const addColor = (index: number, type: 'ignore' | 'selective') => {
    const current = type === 'ignore' ? recolor.ignoredColors : recolor.selectiveColors;
    if (!current.includes(index)) {
      if (type === 'ignore') updateRecolor({ ignoredColors: [...current, index] });
      else updateRecolor({ selectiveColors: [...current, index] });
    }
  };

  // Add multiple colors from lasso (never remove existing)
  const addColors = (indices: number[], type: 'ignore' | 'selective') => {
    const current = type === 'ignore' ? recolor.ignoredColors : recolor.selectiveColors;
    const set = new Set(current);
    let changed = false;
    for (const idx of indices) {
      if (!set.has(idx)) {
        set.add(idx);
        changed = true;
      }
    }
    if (changed) {
      const next = Array.from(set);
      if (type === 'ignore') updateRecolor({ ignoredColors: next });
      else updateRecolor({ selectiveColors: next });
    }
  };

  const handleApplyCscheme = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    pushHistory();
    setProcessing(true);
    setStatusText("Reading cscheme file...");

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.length < 256) {
        throw new Error("Invalid .cscheme file (must be at least 256 bytes)");
      }

      const mapping = bytes.slice(0, 256);

      const updatedShps = state.shps.map(shp => {
        const isUnaffected = !!shp.disableRecolor || (hasAnyIndividualEdit && !shp.individualEdit);
        if (isUnaffected) return shp;

        const newFrames = shp.frames.map(frame => {
          const newIndices = new Uint8Array(frame.originalIndices.length);
          for (let i = 0; i < frame.originalIndices.length; i++) {
            newIndices[i] = mapping[frame.originalIndices[i]];
          }
          return { ...frame, originalIndices: newIndices };
        });
        return { ...shp, frames: newFrames, version: Date.now() + Math.random() };
      });

      setState(prev => ({ ...prev, shps: updatedShps }));
      setStatusText("Cscheme applied.");
    } catch (err) {
      console.error("Cscheme failed:", err);
      setStatusText("Error applying cscheme.");
    } finally {
      setProcessing(false);
      e.target.value = '';
    }
  };

  const handleBgImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const result = evt.target?.result as string;
      if (result) {
        updateRecolor({ bgImage: result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="flex-1 flex flex-col bg-[#080808] overflow-hidden relative">
      {processing && (
        <div className="absolute inset-0 z-[100] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center">
          <div className="w-16 h-16 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-6 shadow-[0_0_20px_rgba(16,185,129,0.3)]"></div>
          <h2 className="text-xl font-black text-white uppercase tracking-[0.3em] mb-2">Recoloring</h2>
          <p className="text-emerald-400 font-mono text-sm uppercase tracking-widest animate-pulse">
            {statusText || "Processing pixels..."}
          </p>
        </div>
      )}

      <div className="p-4 border-b border-neutral-800 bg-neutral-950 flex flex-col gap-4 shadow-2xl z-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
            <h2 className="text-sm font-black text-neutral-400 uppercase tracking-widest shrink-0">Recolor Engine</h2>
            <div className="flex items-center gap-4 bg-neutral-900 px-4 py-2 rounded-xl border border-neutral-800 shrink-0 overflow-x-auto no-scrollbar">
               <label className="flex items-center gap-2 cursor-pointer group whitespace-nowrap">
                  <input type="checkbox" checked={recolor.paletteView} onChange={e => updateRecolor({ paletteView: e.target.checked })} className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-emerald-600 focus:ring-0" />
                  <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 group-hover:text-neutral-200">Palette View</span>
               </label>
               <div className="w-px h-4 bg-neutral-800 mx-1 shrink-0" />
               <label className="flex items-center gap-2 cursor-pointer group whitespace-nowrap">
                  <input type="checkbox" checked={recolor.reducedView} onChange={e => updateRecolor({ reducedView: e.target.checked })} className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-pink-600 focus:ring-0" />
                  <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 group-hover:text-neutral-200">Reduced View</span>
               </label>
               <div className="w-px h-4 bg-neutral-800 mx-1 shrink-0" />
               <label className="flex items-center gap-2 cursor-pointer group whitespace-nowrap">
                  <input type="checkbox" checked={!!recolor.ingameView} onChange={e => updateRecolor({ ingameView: e.target.checked })} className="w-4 h-4 bg-neutral-800 border-neutral-700 rounded text-cyan-500 focus:ring-0" />
                  <span className="text-[10px] font-bold uppercase tracking-tight text-neutral-400 group-hover:text-neutral-200">Ingame</span>
               </label>
               <div className="w-px h-4 bg-neutral-800 mx-1 shrink-0" />
               <ZoomControls zoom={recolor.zoom || 2} onZoomChange={zoom => updateRecolor({ zoom })} />
               <div className="w-px h-4 bg-neutral-800 mx-1 shrink-0" />
               <div className="flex items-center gap-1">
                 <label className="flex items-center gap-1.5 px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-[10px] font-black uppercase tracking-tight text-neutral-300 hover:text-white cursor-pointer transition-colors whitespace-nowrap">
                    <ImageIcon size={12} className="text-cyan-400" />
                    <span>{recolor.bgImage ? 'Change Bg' : 'Background img'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleBgImageUpload} />
                 </label>
                 {recolor.bgImage && (
                   <>
                     {(recolor.bgOffsetX || recolor.bgOffsetY) ? (
                       <button
                         type="button"
                         onClick={() => updateRecolor({ bgOffsetX: 0, bgOffsetY: 0 })}
                         className="px-2 py-1 text-[10px] text-neutral-400 hover:text-cyan-300 rounded hover:bg-neutral-800 transition-colors border border-neutral-800 uppercase font-mono"
                         title="Reset Background Position"
                       >
                         Reset Pos
                       </button>
                     ) : null}
                     <button 
                       type="button" 
                       onClick={() => updateRecolor({ bgImage: null, bgOffsetX: 0, bgOffsetY: 0 })}
                       className="p-1 text-neutral-500 hover:text-red-400 rounded hover:bg-neutral-800 transition-colors"
                       title="Clear Background Image"
                     >
                       <X size={12} />
                     </button>
                   </>
                 )}
               </div>
            </div>
          </div>
          <div className="flex items-center gap-2 lg:gap-4 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            <label className="px-3 lg:px-4 py-2 bg-neutral-900 hover:bg-neutral-800 rounded-lg text-xs font-black text-pink-400 border border-neutral-800 uppercase tracking-widest cursor-pointer active:scale-95 transition-all shrink-0 whitespace-nowrap">
              <span className="hidden sm:inline">Apply </span>cscheme
              <input type="file" className="hidden" accept=".cscheme" onChange={handleApplyCscheme} />
            </label>
            <button 
              type="button" 
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onUndo(); }} 
              disabled={canUndo === false}
              className="px-3 lg:px-4 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 rounded-lg text-xs font-black text-blue-400 border border-neutral-800 uppercase tracking-widest active:scale-95 shrink-0"
            >
              Undo
            </button>
            {onRedo && (
              <button 
                type="button" 
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRedo(); }} 
                disabled={canRedo === false}
                className="px-3 lg:px-4 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-40 rounded-lg text-xs font-black text-blue-400 border border-neutral-800 uppercase tracking-widest active:scale-95 shrink-0"
              >
                Redo
              </button>
            )}
            <button 
              type="button" 
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleApplyAll(); }} 
              className="px-4 lg:px-6 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-black text-white shadow-lg shadow-emerald-900/20 uppercase tracking-widest active:scale-95 shrink-0 whitespace-nowrap"
            >
              {hasAnyIndividualEdit ? `Apply to Selected (${affectedCount})` : 'Apply to All'}
            </button>
          </div>
        </div>

        {/* Sub Tabs: Recolor vs Outlining */}
        <div className="flex items-center gap-2 border-b border-neutral-800/80 pb-2">
          <button
            type="button"
            onClick={() => updateRecolor({ activeTab: 'recolor' })}
            className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
              recolor.activeTab === 'recolor' || !recolor.activeTab
                ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 shadow-sm'
                : 'text-neutral-500 hover:text-neutral-300 border border-transparent'
            }`}
          >
            Recolor
          </button>
          <button
            type="button"
            onClick={() => updateRecolor({ activeTab: 'outlining' })}
            className={`px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
              recolor.activeTab === 'outlining'
                ? 'bg-cyan-600/20 text-cyan-400 border border-cyan-500/40 shadow-sm'
                : 'text-neutral-500 hover:text-neutral-300 border border-transparent'
            }`}
          >
            Outlining
          </button>
        </div>

        {/* Tab Contents */}
        {recolor.activeTab === 'outlining' ? (
          <OutliningControls
            outline={recolor.outline || DEFAULT_OUTLINE_STATE}
            updateOutline={updates => {
              pushHistory();
              updateRecolor({ outline: { ...(recolor.outline || DEFAULT_OUTLINE_STATE), ...updates } });
            }}
            updateRecolor={updateRecolor}
          />
        ) : (
          <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-end">
            <div className="flex-1">
              <RecolorSliders recolor={recolor} updateRecolor={updateRecolor} pushHistory={pushHistory} />
            </div>

            <div className="flex flex-row lg:flex-col gap-2 pb-2 lg:pb-0">
              <div className="relative shrink-0">
                <button 
                  type="button"
                  onClick={(e) => { 
                    e.preventDefault(); 
                    e.stopPropagation(); 
                    setActiveMenu(activeMenu === 'ignore' ? null : 'ignore'); 
                  }}
                  className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-all whitespace-nowrap ${
                    recolor.ignoredColors.length > 0 
                      ? 'bg-orange-600/20 border-orange-500 text-orange-400' 
                      : 'bg-neutral-900 border-neutral-800 text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  Ignore ({recolor.ignoredColors.length})
                </button>
                {activeMenu === 'ignore' && (
                  <div className="absolute top-full right-0 mt-2 z-50">
                    <PaletteSelector 
                      palette={state.palette} 
                      selected={ignoredColorsSet} 
                      onToggle={(idx) => toggleColor(idx, 'ignore')} 
                      onClose={() => { setActiveMenu(null); setIsPickingColor(false); setIsLassoing(false); }}
                      onSet={(indices) => updateRecolor({ ignoredColors: indices })}
                      isPicking={isPickingColor}
                      onTogglePicking={() => {
                        setIsPickingColor(p => !p);
                        setIsLassoing(false);
                      }}
                      isLassoing={isLassoing}
                      onToggleLassoing={() => {
                        setIsLassoing(p => !p);
                        setIsPickingColor(false);
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="relative shrink-0">
                <button 
                  type="button"
                  onClick={(e) => { 
                    e.preventDefault(); 
                    e.stopPropagation(); 
                    setActiveMenu(activeMenu === 'selective' ? null : 'selective'); 
                  }}
                  className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest border transition-all whitespace-nowrap ${
                    recolor.selectiveColors.length > 0 
                      ? 'bg-blue-600/20 border-blue-500 text-blue-400' 
                      : 'bg-neutral-900 border-neutral-800 text-neutral-500 hover:text-neutral-300'
                  }`}
                >
                  Selective ({recolor.selectiveColors.length})
                </button>
                {activeMenu === 'selective' && (
                  <div className="absolute top-full right-0 mt-2 z-50">
                    <PaletteSelector 
                      palette={state.palette} 
                      selected={selectiveColorsSet} 
                      onToggle={(idx) => toggleColor(idx, 'selective')} 
                      onClose={() => { setActiveMenu(null); setIsPickingColor(false); setIsLassoing(false); }}
                      onSet={(indices) => updateRecolor({ selectiveColors: indices })}
                      isPicking={isPickingColor}
                      onTogglePicking={() => {
                        setIsPickingColor(p => !p);
                        setIsLassoing(false);
                      }}
                      isLassoing={isLassoing}
                      onToggleLassoing={() => {
                        setIsLassoing(p => !p);
                        setIsPickingColor(false);
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {(recolor.ignoredColors.length > 0 || recolor.selectiveColors.length > 0) && (
          <div className="flex flex-col gap-2 pt-2 border-t border-neutral-900">
            {recolor.ignoredColors.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-black text-orange-500 uppercase tracking-widest w-20">Ignored:</span>
                <div className="flex flex-wrap gap-1">
                  {recolor.ignoredColors.slice().sort((a: number, b: number) => a - b).map((idx: number) => (
                    <SelectedColorChip key={idx} index={idx} color={state.palette?.[idx]} onRemove={() => toggleColor(idx, 'ignore')} />
                  ))}
                </div>
              </div>
            )}
            {recolor.selectiveColors.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-black text-blue-500 uppercase tracking-widest w-20">Selective:</span>
                <div className="flex flex-wrap gap-1">
                  {recolor.selectiveColors.slice().sort((a: number, b: number) => a - b).map((idx: number) => (
                    <SelectedColorChip key={idx} index={idx} color={state.palette?.[idx]} onRemove={() => toggleColor(idx, 'selective')} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar bg-[#0a0a0a]">
        {state.shps.map(shp => (
          recolor.ingameView ? (
            <IngameShpView 
              key={`${shp.id}-v${shp.version}`} 
              shp={shp} 
              palette={state.palette} 
              setState={setState}
              hasAnyIndividualEdit={hasAnyIndividualEdit}
              filters={{ ...recolor, ignoredColors: ignoredColorsSet, selectiveColors: selectiveColorsSet }}
              bgImage={recolor.bgImage || null}
              bgOffsetX={recolor.bgOffsetX || 0}
              bgOffsetY={recolor.bgOffsetY || 0}
              onUpdateBgOffset={(x, y) => updateRecolor({ bgOffsetX: x, bgOffsetY: y })}
              onZoomChange={(zoom) => updateRecolor({ zoom })}
            />
          ) : (
            <RecolorShpRow 
              key={`${shp.id}-v${shp.version}`} 
              shp={shp} 
              palette={state.palette} 
              setState={setState}
              filters={{ 
                ...recolor, 
                ignoredColors: ignoredColorsSet, 
                selectiveColors: selectiveColorsSet,
                outline: recolor.outline,
                zoom: recolor.zoom
              }}
              reducedView={recolor.reducedView}
              isPickingColor={isPickingColor}
              isLassoing={isLassoing}
              hasAnyIndividualEdit={hasAnyIndividualEdit}
              onPickColor={(idx) => {
                if (activeMenu) addColor(idx, activeMenu);
              }}
              onPickColors={(indices) => {
                if (activeMenu) addColors(indices, activeMenu);
              }}
            />
          )
        ))}
      </div>
    </div>
  );
};

export default RecolorTab;
