
import React from 'react';
import { EditorState } from '../types';
import ShpResourceItem from './ShpResourceItem';
import PalettePanel from './PalettePanel';
import { Trash2 } from 'lucide-react';

interface SidebarProps {
  state: EditorState;
  isOpen: boolean;
  onClose: () => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onAddItem: (shpId: string, frameIndex: number) => void;
  onAddMultiple: (shpId: string, frameIndices: number[]) => void;
  onPlaceAllFrames: (shpId: string, limit?: number) => void;
  onPlaceAllOfAll: (noShadows: boolean) => void;
  onRemoveShpFrames: (shpId: string) => void;
  onDeleteShp: (id: string) => void;
  onRemoveAllAssets: () => void;
  onToggleShadows: (id: string) => void;
  onToggleAllShadows: () => void;
  onDownloadAll: () => void;
  onDownloadSingle: (id: string) => void;
  setUseIndex1: (val: boolean) => void;
  setCanvasSize: (w: number, h: number) => void;
  onSelectRemotePalette: (buffer: ArrayBuffer, name: string) => void;
  onSaveProject: () => void;
  onLoadProject: (e: React.ChangeEvent<HTMLInputElement>) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  projectInputRef: React.RefObject<HTMLInputElement | null>;
}

const Sidebar: React.FC<SidebarProps> = ({ 
  state, isOpen, onClose, onFileUpload, onAddItem, onAddMultiple, onPlaceAllFrames, onPlaceAllOfAll, onRemoveShpFrames, onDeleteShp, onRemoveAllAssets, onToggleShadows,
  onToggleAllShadows, onDownloadAll, onDownloadSingle, setUseIndex1, setCanvasSize,
  onSelectRemotePalette, onSaveProject, onLoadProject,
  fileInputRef, projectInputRef
}) => {
  return (
    <>
      {/* Backdrop for mobile */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm"
          onClick={onClose}
        />
      )}

      <aside className={`fixed lg:static inset-y-0 left-0 w-80 flex flex-col border-r border-neutral-800 bg-neutral-900 shadow-2xl lg:shadow-none z-50 transition-transform duration-300 transform ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent mb-1 leading-tight break-words">
              ChocolateSHPcookie—batcher 🍪🧑‍🍳
            </h1>
            <p className="text-neutral-500 text-xs text-nowrap">Bulk SHP Processor</p>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="lg:hidden p-2 text-neutral-500 hover:text-white"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto custom-scrollbar">
        <section>
          <h2 className="text-xs uppercase font-semibold text-neutral-500 mb-3 tracking-wider">Project</h2>
          <div className="space-y-2">
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); fileInputRef.current?.click(); }}
              className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 transition-colors rounded cursor-pointer font-black text-white shadow-lg uppercase tracking-widest text-[11px]"
            >
              Load Assets
            </button>
            <input 
              ref={fileInputRef}
              type="file" 
              multiple 
              className="hidden" 
              onChange={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onFileUpload(e);
              }} 
              accept=".shp,.tem,.sno,.pal" 
            />
            <div className="grid grid-cols-2 gap-2">
              <button 
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSaveProject(); }} 
                className="px-4 py-1.5 bg-neutral-800 hover:bg-neutral-700 rounded text-[11px] font-bold border border-neutral-700 transition-colors flex items-center justify-center gap-2"
              >
                Save Preset
              </button>
              <button 
                type="button"
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); projectInputRef.current?.click(); }}
                className="px-4 py-1.5 bg-neutral-800 hover:bg-neutral-700 rounded text-[11px] font-bold border border-neutral-700 transition-colors flex items-center justify-center gap-2 cursor-pointer uppercase tracking-tight"
              >
                Load Preset
              </button>
              <input 
                ref={projectInputRef}
                type="file" 
                className="hidden" 
                onChange={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onLoadProject(e);
                }} 
                accept=".json" 
              />
            </div>
          </div>
        </section>

        <PalettePanel 
          onSelect={onSelectRemotePalette} 
          currentPaletteName={state.paletteName} 
        />

        <section className="bg-neutral-800/20 p-3 rounded border border-neutral-800">
          <h2 className="text-xs uppercase font-semibold text-neutral-500 mb-3 tracking-wider">Canvas Settings</h2>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-[10px] text-neutral-400 mb-1">
                <span>Width: {state.canvasWidth}px</span>
              </div>
              <input 
                type="range" min="128" max="4096" step="64"
                value={state.canvasWidth} 
                onChange={(e) => setCanvasSize(parseInt(e.target.value), state.canvasHeight)}
                className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-neutral-400 mb-1">
                <span>Height: {state.canvasHeight}px</span>
              </div>
              <input 
                type="range" min="128" max="4096" step="64"
                value={state.canvasHeight} 
                onChange={(e) => setCanvasSize(state.canvasWidth, parseInt(e.target.value))}
                className="w-full h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer"
              />
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-xs uppercase font-semibold text-neutral-500 mb-3 tracking-wider">Bake Options</h2>
          <label className="flex items-center gap-2 text-neutral-300 cursor-pointer bg-neutral-800/40 p-2 rounded hover:bg-neutral-800/60 transition-colors" title="Force transparent areas from the original frame back to Index 0 upon baking">
            <input 
              type="checkbox" checked={state.useIndex1AsMask} 
              onChange={(e) => setUseIndex1(e.target.checked)}
              className="form-checkbox h-4 w-4 text-blue-600 bg-neutral-800 border-neutral-700 rounded"
            />
            <span className="font-medium">Restore Index 0 Mask</span>
          </label>
          <p className="text-[10px] text-neutral-500 mt-2 px-1 leading-relaxed">
            When enabled, the original transparency (Index 0) of each frame is preserved during baking, acting as a stencil for the overlay.
          </p>
        </section>

        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs uppercase font-semibold text-neutral-500 tracking-wider">Resources</h2>
            <div className="flex flex-col items-end gap-1">
              {state.shps.length > 0 && (
                <>
                  <button 
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onPlaceAllOfAll(false); }} 
                    className="text-blue-400 hover:text-blue-300 text-[10px] font-bold uppercase tracking-tight flex items-center gap-1"
                    title="Place all frames of ALL loaded SHPs"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                    ALL ALL
                  </button>
                  <button 
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onPlaceAllOfAll(true); }} 
                    className="text-cyan-400 hover:text-cyan-300 text-[10px] font-bold uppercase tracking-tight flex items-center gap-1"
                    title="Place all frames (No Shadows) of ALL loaded SHPs"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                    ALL ALL NO SHADOWS
                  </button>
                  <button 
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggleAllShadows(); }} 
                    className="text-orange-400 hover:text-orange-300 text-[10px] font-bold uppercase tracking-tight flex items-center gap-1"
                    title="Enable or disable shadow frames for all loaded resources"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                    EN/DISABLE SHADOWS FOR ALL
                  </button>
                  <button 
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDownloadAll(); }} 
                    className="text-green-400 hover:text-green-300 text-[10px] font-bold uppercase tracking-tight"
                  >
                    ZIP ALL
                  </button>
                  <button 
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRemoveAllAssets(); }} 
                    className="text-red-400 hover:text-red-300 text-[10px] font-bold uppercase tracking-tight flex items-center gap-1 hover:underline"
                    title="Remove all loaded assets and clear canvas"
                  >
                    <Trash2 className="w-3 h-3" />
                    REMOVE ALL
                  </button>
                </>
              )}
            </div>
          </div>
          
          <div className="space-y-3 pb-8">
            {state.shps.map(shp => (
              <ShpResourceItem 
                key={shp.id} 
                shp={shp} 
                palette={state.palette} 
                paletteName={state.paletteName}
                onAddItem={onAddItem} 
                onAddMultiple={onAddMultiple}
                onPlaceAll={onPlaceAllFrames}
                onRemoveFrames={onRemoveShpFrames}
                onDelete={onDeleteShp} 
                onToggleShadows={onToggleShadows}
                onDownload={onDownloadSingle} 
              />
            ))}
          </div>
        </section>
      </div>
    </aside>
    </>
  );
};

export default Sidebar;
