
import React from 'react';
import { EditorState, Palette } from '../types';
import { parsePaletteBuffer } from '../services/paletteService';
import { Upload, ArrowRight, Palette as PaletteIcon, CheckCircle2, Download } from 'lucide-react';

interface PaletteTabProps {
  state: EditorState;
  setState: React.Dispatch<React.SetStateAction<EditorState>>;
  onConvert: () => void;
  onDownloadAll: () => void;
}

const ColorGrid: React.FC<{ palette: Palette | null; title: string; name: string | null }> = ({ palette, title, name }) => {
  return (
    <div className="flex flex-col gap-3 bg-neutral-800/30 p-4 rounded-xl border border-neutral-800 flex-1">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <PaletteIcon size={16} className="text-neutral-500" />
          <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-400">{title}</h3>
        </div>
        <span className="text-[10px] font-mono text-neutral-500 bg-neutral-900 px-2 py-0.5 rounded border border-neutral-800">
          {name || 'None Loaded'}
        </span>
      </div>
      
      <div className="grid grid-cols-16 gap-px bg-neutral-900 p-1 rounded border border-neutral-700/50 shadow-inner aspect-square">
        {palette ? palette.map((color, i) => (
          <div 
            key={i} 
            className="w-full h-full" 
            style={{ backgroundColor: `rgb(${color.r}, ${color.g}, ${color.b})` }}
            title={`Index ${i}: rgb(${color.r}, ${color.g}, ${color.b})`}
          />
        )) : (
          Array.from({ length: 256 }).map((_, i) => (
            <div key={i} className="w-full h-full bg-neutral-800/20" />
          ))
        )}
      </div>
    </div>
  );
};

const PaletteTab: React.FC<PaletteTabProps> = ({ state, setState, onConvert, onDownloadAll }) => {
  const [showDone, setShowDone] = React.useState(false);

  const handleConvert = () => {
    onConvert();
    setShowDone(true);
    setTimeout(() => setShowDone(false), 3000);
  };

  const handleFileDrop = async (e: React.DragEvent, type: 'source' | 'target') => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.name.toLowerCase().endsWith('.pal')) {
      const buffer = await file.arrayBuffer();
      const palette = parsePaletteBuffer(buffer);
      const name = file.name.replace(/\.pal$/i, '');
      
      setState(prev => ({
        ...prev,
        [type === 'source' ? 'palette' : 'targetPalette']: palette,
        [type === 'source' ? 'paletteName' : 'targetPaletteName']: name
      }));
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>, type: 'source' | 'target') => {
    const file = e.target.files?.[0];
    if (file) {
      const buffer = await file.arrayBuffer();
      const palette = parsePaletteBuffer(buffer);
      const name = file.name.replace(/\.pal$/i, '');
      
      setState(prev => ({
        ...prev,
        [type === 'source' ? 'palette' : 'targetPalette']: palette,
        [type === 'source' ? 'paletteName' : 'targetPaletteName']: name
      }));
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-8 custom-scrollbar bg-[#151515]">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <h1 className="text-xl lg:text-2xl font-black tracking-tighter text-white flex items-center gap-3">
              Batch Palette Conversion
              <span className="text-[10px] font-bold bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full border border-emerald-500/20">BETA</span>
            </h1>
            <p className="text-neutral-500 text-xs lg:text-sm max-w-2xl leading-relaxed">
              Remap all loaded SHP resources to a new color palette. Each pixel will be mapped to the nearest perceptual match in the target palette.
            </p>
          </div>
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onDownloadAll(); }}
            disabled={state.shps.length === 0}
            className="w-full lg:w-auto px-4 py-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-30 text-white rounded-lg text-xs font-bold border border-neutral-700 transition-all flex items-center justify-center gap-2"
          >
            <Download size={16} />
            Zip All
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr,auto,1fr] gap-8 items-center">
          {/* Source Palette */}
          <div className="space-y-4">
            <ColorGrid palette={state.palette} title="Current Palette" name={state.paletteName} />
            <label 
              onDragOver={e => e.preventDefault()}
              onDrop={e => handleFileDrop(e, 'source')}
              className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-neutral-800 rounded-xl hover:border-neutral-700 hover:bg-neutral-800/20 transition-all cursor-pointer group"
            >
              <Upload size={20} className="text-neutral-600 group-hover:text-neutral-400 transition-colors" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 group-hover:text-neutral-300">Drop Source .PAL</span>
              <input type="file" className="hidden" accept=".pal" onChange={e => handleFileSelect(e, 'source')} />
            </label>
          </div>

          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-500 shadow-lg">
              <ArrowRight size={24} />
            </div>
          </div>

          {/* Target Palette */}
          <div className="space-y-4">
            <ColorGrid palette={state.targetPalette} title="Target Palette" name={state.targetPaletteName} />
            <label 
              onDragOver={e => e.preventDefault()}
              onDrop={e => handleFileDrop(e, 'target')}
              className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-neutral-800 rounded-xl hover:border-neutral-700 hover:bg-neutral-800/20 transition-all cursor-pointer group"
            >
              <Upload size={20} className="text-neutral-600 group-hover:text-neutral-400 transition-colors" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 group-hover:text-neutral-300">Drop Target .PAL</span>
              <input type="file" className="hidden" accept=".pal" onChange={e => handleFileSelect(e, 'target')} />
            </label>
          </div>
        </div>

        <div className="bg-neutral-800/20 rounded-2xl border border-neutral-800 p-8 flex flex-col items-center gap-6 text-center">
          <div className="space-y-2">
            <h2 className="text-lg font-bold text-white">Ready to convert?</h2>
            <p className="text-neutral-500 text-xs max-w-md mx-auto">
              This will process {state.shps.length} SHP files and {state.shps.reduce((acc, s) => acc + s.frames.length, 0)} frames. 
              The current palette will be replaced by the target palette after conversion.
            </p>
          </div>

          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleConvert(); }}
            disabled={!state.palette || !state.targetPalette || state.shps.length === 0}
            className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-30 disabled:hover:bg-emerald-600 text-white rounded-xl font-bold transition-all shadow-xl shadow-emerald-900/20 flex items-center gap-3 active:scale-95 relative"
          >
            <CheckCircle2 size={20} />
            Convert All Resources
            
            {showDone && (
              <div className="absolute -top-12 left-1/2 -translate-x-1/2 px-4 py-2 bg-emerald-500 text-white text-xs font-black rounded-full shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-500">
                CONVERSION DONE!
              </div>
            )}
          </button>

          {!state.targetPalette && (
            <p className="text-[10px] text-orange-500 font-bold uppercase tracking-widest animate-pulse">
              Select a target palette from the sidebar or drag a file above
            </p>
          )}
        </div>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 bg-neutral-900/50 border border-neutral-800 rounded-xl space-y-2">
            <h4 className="text-[10px] font-black uppercase text-neutral-500 tracking-widest">Perceptual Mapping</h4>
            <p className="text-[11px] text-neutral-400 leading-relaxed">Uses Euclidean distance in RGB space to find the best match for every pixel.</p>
          </div>
          <div className="p-4 bg-neutral-900/50 border border-neutral-800 rounded-xl space-y-2">
            <h4 className="text-[10px] font-black uppercase text-neutral-500 tracking-widest">Batch Processing</h4>
            <p className="text-[11px] text-neutral-400 leading-relaxed">Automatically updates all frames in all loaded SHP files in a single pass.</p>
          </div>
          <div className="p-4 bg-neutral-900/50 border border-neutral-800 rounded-xl space-y-2">
            <h4 className="text-[10px] font-black uppercase text-neutral-500 tracking-widest">Undo Support</h4>
            <p className="text-[11px] text-neutral-400 leading-relaxed">Conversion is added to history. Press Ctrl+Z if the results aren't what you expected.</p>
          </div>
        </section>
      </div>

      <style>{`
        .grid-cols-16 {
          grid-template-columns: repeat(16, minmax(0, 1fr));
        }
      `}</style>
    </div>
  );
};

export default PaletteTab;
