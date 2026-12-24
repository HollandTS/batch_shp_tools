
import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

const TS_PALETTES = [
  "anim", "cameo", "dropship", "isosno", "isotem", "mousepal", 
  "palette", "snow", "temperat", "unitsno", "unittem", "waypoint"
];

const YR_PALETTES = [
  "desert", "isodes", "isolun", "isoubn", "libdes", "liblun", "libubn",
  "lunar", "observer", "radaryuri", "unitdes", "unitlun", "unitubn", "urbann"
];

const BASE_URL = "https://raw.githubusercontent.com/HollandTS/retro_building_generator/main/";

interface PalettePanelProps {
  onSelect: (buffer: ArrayBuffer, name: string) => void;
  currentPaletteName: string | null;
}

const PalettePanel: React.FC<PalettePanelProps> = ({ onSelect, currentPaletteName }) => {
  const [loadingName, setLoadingName] = React.useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = React.useState(false);

  const handleSelect = async (name: string, folder: 'TS' | 'YR') => {
    setLoadingName(name);
    try {
      const resp = await fetch(`${BASE_URL}${folder}/${name}.pal`);
      if (!resp.ok) throw new Error("Failed to fetch palette");
      const buffer = await resp.arrayBuffer();
      onSelect(buffer, name);
    } catch (err) {
      console.error(`Failed to load palette: ${name}.pal from ${folder}`, err);
    } finally {
      setLoadingName(null);
    }
  };

  const PaletteList = ({ list, folder }: { list: string[], folder: 'TS' | 'YR' }) => (
    <div className="flex flex-col gap-1">
      {list.map(name => (
        <button
          key={`${folder}-${name}`}
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleSelect(name, folder); }}
          disabled={loadingName !== null}
          className={`px-2 py-0.5 text-[10px] font-mono text-left rounded border transition-all truncate flex items-center justify-between
            ${loadingName === name ? 'bg-blue-600/30 border-blue-500/50 animate-pulse' : 
              'bg-neutral-800/40 border-neutral-700/50 hover:border-neutral-500 hover:bg-neutral-800/60'}
            ${currentPaletteName === name ? 'ring-1 ring-blue-500 border-blue-500 bg-blue-900/20 text-white' : 'text-neutral-400'}`}
        >
          <span className="truncate">{name}</span>
          {currentPaletteName === name && (
            <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-sm" />
          )}
        </button>
      ))}
    </div>
  );

  return (
    <section className={`flex flex-col transition-all duration-300 ${isCollapsed ? 'h-auto mb-2' : 'h-[450px]'}`}>
      <div 
        className="flex items-center justify-between mb-4 border-b border-neutral-800 pb-1 cursor-pointer hover:bg-neutral-800/30 px-1 rounded transition-colors group"
        onClick={() => setIsCollapsed(!isCollapsed)}
      >
        <h2 className="text-xs uppercase font-black text-neutral-500 tracking-widest group-hover:text-neutral-400 transition-colors">
          Palettes
        </h2>
        <div className="text-neutral-500 group-hover:text-neutral-300">
          {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </div>
      </div>
      
      {!isCollapsed && (
        <div className="flex gap-3 flex-1 overflow-hidden">
          {/* TS Column */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <h3 className="text-[10px] uppercase font-black text-blue-500 mb-2 tracking-widest px-1">
              TS
            </h3>
            <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar">
              <PaletteList list={TS_PALETTES} folder="TS" />
            </div>
          </div>

          {/* YR Column */}
          <div className="flex-1 flex flex-col overflow-hidden border-l border-neutral-800 pl-3">
            <h3 className="text-[10px] uppercase font-black text-orange-500 mb-2 tracking-widest px-1">
              YR
            </h3>
            <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar">
              <PaletteList list={YR_PALETTES} folder="YR" />
            </div>
          </div>
        </div>
      )}

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 3px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #262626; border-radius: 2px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #333; }
      `}</style>
    </section>
  );
};

export default PalettePanel;
