
import React, { useState, useEffect, useCallback } from 'react';
import { ShpFormat80, writeShp, downloadShpFile } from './services/shpService';
import { parsePaletteBuffer, findNearestColor, DEFAULT_PALETTE } from './services/paletteService';
import { exportProject, importProject } from './services/projectService';
import { cloneEditorState } from './services/historyService';
import { ShpData, Palette, CanvasItem, EditorState } from './types';
import Sidebar from './components/Sidebar';
import CanvasArea from './components/CanvasArea';
import Toolbar from './components/Toolbar';
import ResizeTab from './components/ResizeTab';
import RecolorTab from './components/RecolorTab';
import JSZip from 'jszip';
import PaletteTab from './components/PaletteTab';
import GifTab from './components/GifTab';
import { CompanyLogo } from './components/CompanyLogo';

type Tab = 'canvas' | 'resize' | 'palette' | 'recolor' | 'gif';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('canvas');
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const projectInputRef = React.useRef<HTMLInputElement>(null);
  
  const [state, setState] = useState<EditorState>({
    shps: [],
    palette: DEFAULT_PALETTE,
    paletteName: 'Grayscale (Default)',
    items: [],
    selection: [],
    useIndex1AsMask: true,
    canvasWidth: 800,
    canvasHeight: 800,
    targetPalette: null,
    targetPaletteName: null,
    snapOverlap: false,
    showGrid: false,
    gridSize: 32,
    recolorState: {
      sharpness: 0,
      hue: 0,
      saturation: 100,
      brightness: 100,
      contrast: 100,
      paletteView: false,
      reducedView: true,
      ignoredColors: [],
      selectiveColors: []
    },
    overlayState: {
      offset: { x: 0, y: 0 },
      size: { w: 0, h: 0 },
      opacity: 100,
      mode: 'translucent',
      sharpness: 0,
      hue: 0,
      saturation: 100,
      brightness: 100,
      contrast: 100,
      bgRemoveColor: null,
      bgRemoveTolerance: 10,
      bgRemoveDesaturate: 0,
      removeOriginal: false,
      paletteView: false
    },
    history: [],
    future: []
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bakedLayer, setBakedLayer] = useState<ImageData | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const pushHistory = useCallback(() => {
    setState(prev => {
      const snapshot = cloneEditorState(prev);
      const currentHistory = prev.history || [];
      const updatedHistory = [...currentHistory, snapshot].slice(-25);
      return {
        ...prev,
        history: updatedHistory,
        future: []
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setState(prev => {
      const currentHistory = prev.history || [];
      if (currentHistory.length === 0) return prev;

      const previousState = currentHistory[currentHistory.length - 1];
      const newHistory = currentHistory.slice(0, currentHistory.length - 1);
      const currentSnapshot = cloneEditorState(prev);
      const newFuture = [...(prev.future || []), currentSnapshot].slice(-25);

      return {
        ...previousState,
        history: newHistory,
        future: newFuture
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setState(prev => {
      const currentFuture = prev.future || [];
      if (currentFuture.length === 0) return prev;

      const nextState = currentFuture[currentFuture.length - 1];
      const newFuture = currentFuture.slice(0, currentFuture.length - 1);
      const currentSnapshot = cloneEditorState(prev);
      const newHistory = [...(prev.history || []), currentSnapshot].slice(-25);

      return {
        ...nextState,
        history: newHistory,
        future: newFuture
      };
    });
  }, []);

  const adjustCanvasToContent = useCallback((items: CanvasItem[]) => {
    setState(prev => {
        let maxW = prev.canvasWidth;
        let maxH = prev.canvasHeight;
        
        const shpMap = new Map<string, ShpData>(prev.shps.map(s => [s.id, s]));
        
        items.forEach(item => {
            const shp = shpMap.get(item.shpId);
            if (shp) {
                const frame = shp.frames[item.frameIndex];
                maxW = Math.max(maxW, item.posX + frame.width + 100);
                maxH = Math.max(maxH, item.posY + frame.height + 100);
            }
        });

        if (maxW !== prev.canvasWidth || maxH !== prev.canvasHeight) {
            return { ...prev, canvasWidth: maxW, canvasHeight: maxH };
        }
        return prev;
    });
  }, []);

  const processFiles = useCallback(async (files: File[]) => {
    if (files.length === 0 || isProcessing) return;
    pushHistory();
    setIsProcessing(true);
    
    try {
      for (const file of files) {
        const name = file.name.toLowerCase();
        
        try {
          const buffer = await file.arrayBuffer();
          
          if (name.endsWith('.pal')) {
            const foundPalette = parsePaletteBuffer(buffer);
            const foundPaletteName = file.name.replace(/\.pal$/i, '');
            setState(prev => ({
              ...prev,
              palette: foundPalette,
              paletteName: foundPaletteName
            }));
          } else {
            const parsed = ShpFormat80.parse(buffer);
            if (parsed.width > 2048 || parsed.height > 2048) {
               console.warn(`[App] Skipping ${file.name} - dimensions too large (${parsed.width}x${parsed.height})`);
               continue;
            }
            
            const newShp: ShpData = {
              id: Math.random().toString(36).substr(2, 9),
              name: file.name,
              width: parsed.width,
              height: parsed.height,
              frames: parsed.frames,
              version: 0,
              hasShadows: true
            };

            setState(prev => ({
              ...prev,
              shps: [...prev.shps, newShp]
            }));
          }
        } catch (err) {
          console.error(`Error processing ${file.name}:`, err);
        }
        
        // Larger yield to let UI breathe between files
        await new Promise(r => setTimeout(r, 30));
      }
    } finally {
      setIsProcessing(false);
    }
  }, [isProcessing]);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files) as File[];
    
    // Clear input IMMEDIATELY so the same file can be reloaded if needed
    e.target.value = '';

    // Pass processing to the async function
    processFiles(files);
  }, [processFiles]);

  useEffect(() => {
    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };

    const handleDrop = async (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length > 0) {
        await processFiles(files);
      }
    };

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('drop', handleDrop);
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [handleUndo, handleRedo, processFiles]);

  const setRemotePalette = (buffer: ArrayBuffer, name: string) => {
    try {
      pushHistory();
      const parsed = parsePaletteBuffer(buffer);
      // Always update the main palette used for rendering frames in Sidebar/Canvas
      setState(prev => ({
        ...prev,
        palette: parsed,
        paletteName: name,
        // If we are in the palette tab, also set it as a target for conversion
        ...(activeTab === 'palette' ? {
          targetPalette: parsed,
          targetPaletteName: name,
        } : {})
      }));
    } catch (err) {
      console.error("Failed to parse remote palette:", err);
    }
  };

  const batchConvertPalette = useCallback(() => {
    if (!state.palette || !state.targetPalette) {
      alert("Both current and target palettes must be loaded.");
      return;
    }

    pushHistory();
    const sourcePalette = state.palette;
    const targetPalette = state.targetPalette;

    // Pre-calculate mapping for performance
    const mapping = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      if (i === 0 || i === 1) {
        mapping[i] = i;
        continue;
      }
      const color = sourcePalette[i];
      // Find nearest color in target palette, but skip indices 0 and 1
      let minDist = Infinity;
      let bestIndex = 2;
      for (let j = 2; j < targetPalette.length; j++) {
        const tc = targetPalette[j];
        const dist = Math.pow(color.r - tc.r, 2) + Math.pow(color.g - tc.g, 2) + Math.pow(color.b - tc.b, 2);
        if (dist < minDist) {
          minDist = dist;
          bestIndex = j;
        }
      }
      mapping[i] = bestIndex;
    }

    setState(prev => ({
      ...prev,
      shps: prev.shps.map(shp => ({
        ...shp,
        frames: shp.frames.map(frame => {
          const newIndices = new Uint8Array(frame.originalIndices.length);
          for (let i = 0; i < frame.originalIndices.length; i++) {
            newIndices[i] = mapping[frame.originalIndices[i]];
          }
          return { ...frame, originalIndices: newIndices };
        }),
        version: Date.now()
      })),
      palette: targetPalette,
      paletteName: state.targetPaletteName,
      targetPalette: null,
      targetPaletteName: null
    }));
  }, [state.palette, state.targetPalette, state.targetPaletteName, pushHistory]);

  const deleteShp = (id: string) => {
    pushHistory();
    setState(prev => ({
      ...prev,
      shps: prev.shps.filter(s => s.id !== id),
      items: prev.items.filter(i => i.shpId !== id),
    }));
  };

  const toggleShpShadows = (id: string) => {
    pushHistory();
    setState(prev => ({
      ...prev,
      shps: prev.shps.map(s => s.id === id ? { ...s, hasShadows: !s.hasShadows } : s)
    }));
  };

  const toggleAllShpShadows = () => {
    pushHistory();
    setState(prev => {
      const anyHasShadows = prev.shps.some(s => s.hasShadows);
      // If any have shadows enabled, disable them all (majority/toggle logic)
      // Or if all disabled, enable all.
      const newState = !anyHasShadows;
      return {
        ...prev,
        shps: prev.shps.map(s => ({ ...s, hasShadows: newState }))
      };
    });
  };

  const addItemToCanvas = (shpId: string, frameIndex: number) => {
    pushHistory();
    setState(prev => {
      const shp = prev.shps.find(s => s.id === shpId);
      const b = getBounds(shp, frameIndex);
      
      const newItem: CanvasItem = {
        id: Math.random().toString(36).substr(2, 9),
        shpId,
        frameIndex,
        posX: 50 - b.x,
        posY: 50 - b.y,
        zIndex: prev.items.length,
      };
      const nextItems = [...prev.items, newItem];
      setTimeout(() => adjustCanvasToContent(nextItems), 0);
      return {
        ...prev,
        items: nextItems,
        selection: [newItem.id],
      };
    });
  };

  const addMultipleItemsToCanvas = (shpId: string, frameIndices: number[]) => {
    pushHistory();
    setState(prev => {
      const shp = prev.shps.find(s => s.id === shpId);
      const newItems: CanvasItem[] = [];
      const currentSelection: string[] = [];

      frameIndices.forEach((fIdx, i) => {
        const id = Math.random().toString(36).substr(2, 9);
        const b = getBounds(shp, fIdx);
        
        newItems.push({
          id,
          shpId,
          frameIndex: fIdx,
          posX: 50 + (i * 5) - b.x,
          posY: 50 + (i * 5) - b.y,
          zIndex: prev.items.length + i,
        });
        currentSelection.push(id);
      });

      const nextItems = [...prev.items, ...newItems];
      setTimeout(() => adjustCanvasToContent(nextItems), 0);
      return {
        ...prev,
        items: nextItems,
        selection: currentSelection,
      };
    });
  };

  const deleteSelectedItems = () => {
    pushHistory();
    setState(prev => ({
      ...prev,
      items: prev.items.filter(item => !prev.selection.includes(item.id)),
      selection: [],
    }));
  };

  const removeShpFramesFromCanvas = (shpId: string) => {
    pushHistory();
    setState(prev => ({
      ...prev,
      items: prev.items.filter(i => i.shpId !== shpId),
      selection: prev.selection.filter(sid => !prev.items.find(i => i.id === sid && i.shpId === shpId))
    }));
  };

  const getBounds = (shp: ShpData | undefined, frameIndex: number) => {
    const f = shp?.frames[frameIndex];
    if (!f) return { x: 0, y: 0, w: 0, h: 0 };
    const b = f.contentBounds;
    return { x: b.minX, y: b.minY, w: b.maxX - b.minX + 1, h: b.maxY - b.minY + 1 };
  };

  const placeAllFrames = (shpId: string, limit?: number) => {
    const shp = state.shps.find(s => s.id === shpId);
    if (!shp) return;
    pushHistory();

    setState(prev => {
      const newItems: CanvasItem[] = [];
      const frameLimit = limit ?? shp.frames.length;
      const itemsPerRow = Math.ceil(Math.sqrt(frameLimit));
      
      const bounds = shp.frames.slice(0, frameLimit).map((_, idx) => getBounds(shp, idx));

      // Find current bottom to avoid overlapping
      let startY = 0;
      if (prev.items.length > 0) {
        prev.items.forEach(item => {
          const s = prev.shps.find(sh => sh.id === item.shpId);
          if (s) {
            const f = s.frames[item.frameIndex];
            if (f) startY = Math.max(startY, item.posY + f.height);
          }
        });
        startY += 20;
      }

      let currentY = startY;
      for (let rowIdx = 0; rowIdx < Math.ceil(frameLimit / itemsPerRow); rowIdx++) {
        let currentX = 0;
        let maxRowH = 0;
        
        for (let colIdx = 0; colIdx < itemsPerRow; colIdx++) {
          const idx = rowIdx * itemsPerRow + colIdx;
          if (idx >= frameLimit) break;
          
          const b = bounds[idx];
          newItems.push({
            id: Math.random().toString(36).substr(2, 9),
            shpId,
            frameIndex: idx,
            posX: currentX - b.x,
            posY: currentY - b.y,
            zIndex: prev.items.length + idx,
          });
          
          currentX += b.w;
          maxRowH = Math.max(maxRowH, b.h);
        }
        currentY += maxRowH;
      }

      const nextItems = [...prev.items, ...newItems];
      setTimeout(() => adjustCanvasToContent(nextItems), 0);
      return {
        ...prev,
        items: nextItems,
      };
    });
  };

  const placeAllFramesOfAllShps = (noShadows: boolean = false) => {
    pushHistory();
    setState(prev => {
      const newItems: CanvasItem[] = [...prev.items];
      let currentGlobalY = 0;

      // Find current bottom
      if (newItems.length > 0) {
        newItems.forEach(item => {
          const s = prev.shps.find(sh => sh.id === item.shpId);
          if (s) {
            const f = s.frames[item.frameIndex];
            if (f) currentGlobalY = Math.max(currentGlobalY, item.posY + f.height);
          }
        });
        currentGlobalY += 20;
      }

      prev.shps.forEach(shp => {
        const frameLimit = noShadows ? Math.floor(shp.frames.length / 2) : shp.frames.length;
        if (frameLimit <= 0) return;

        const itemsPerRow = Math.ceil(Math.sqrt(frameLimit));
        const bounds = shp.frames.slice(0, frameLimit).map((_, idx) => getBounds(shp, idx));

        let shpCurrentY = 0;
        for (let rowIdx = 0; rowIdx < Math.ceil(frameLimit / itemsPerRow); rowIdx++) {
          let currentX = 0;
          let maxRowH = 0;
          
          for (let colIdx = 0; colIdx < itemsPerRow; colIdx++) {
            const idx = rowIdx * itemsPerRow + colIdx;
            if (idx >= frameLimit) break;
            
            const b = bounds[idx];
            newItems.push({
              id: Math.random().toString(36).substr(2, 9),
              shpId: shp.id,
              frameIndex: idx,
              posX: currentX - b.x,
              posY: currentGlobalY + shpCurrentY - b.y,
              zIndex: newItems.length,
            });
            
            currentX += b.w;
            maxRowH = Math.max(maxRowH, b.h);
          }
          shpCurrentY += maxRowH;
        }
        currentGlobalY += shpCurrentY + 40; // Extra padding between SHPs
      });

      setTimeout(() => adjustCanvasToContent(newItems), 0);
      return {
        ...prev,
        items: newItems,
      };
    });
  };

  const updateItem = (id: string, updates: Partial<CanvasItem>) => {
    setState(prev => {
        const nextItems = prev.items.map(item => item.id === id ? { ...item, ...updates } : item);
        if (updates.posX || updates.posY) {
            setTimeout(() => adjustCanvasToContent(nextItems), 0);
        }
        return { ...prev, items: nextItems };
    });
  };

  const stackInGrid = () => {
    pushHistory();
    setState(prev => {
      const activeItems = prev.selection.length > 0 
        ? prev.items.filter(i => prev.selection.includes(i.id))
        : prev.items;

      if (activeItems.length === 0) return prev;

      let startX = 0;
      let startY = 0;

      if (prev.selection.length > 0) {
        startX = Math.min(...activeItems.map(i => {
          const shp = prev.shps.find(s => s.id === i.shpId);
          const b = getBounds(shp, i.frameIndex);
          return i.posX + b.x;
        }));
        startY = Math.min(...activeItems.map(i => {
          const shp = prev.shps.find(s => s.id === i.shpId);
          const b = getBounds(shp, i.frameIndex);
          return i.posY + b.y;
        }));
      }

      const sorted = [...activeItems].sort((a, b) => {
        if (a.shpId !== b.shpId) return a.shpId.localeCompare(b.shpId);
        return a.frameIndex - b.frameIndex;
      });

      const itemsPerRow = Math.ceil(Math.sqrt(sorted.length));
      
      // Calculate bounds for all items
      const itemBounds = sorted.map(item => {
        const shp = prev.shps.find(s => s.id === item.shpId);
        return getBounds(shp, item.frameIndex);
      });

      const updatedMap = new Map();
      let currentY = startY;
      
      for (let rowIdx = 0; rowIdx < Math.ceil(sorted.length / itemsPerRow); rowIdx++) {
        let currentX = startX;
        let maxRowH = 0;
        
        for (let colIdx = 0; colIdx < itemsPerRow; colIdx++) {
          const idx = rowIdx * itemsPerRow + colIdx;
          if (idx >= sorted.length) break;
          
          const item = sorted[idx];
          const b = itemBounds[idx];
          
          updatedMap.set(item.id, {
            posX: currentX - b.x,
            posY: currentY - b.y,
          });
          
          currentX += b.w;
          maxRowH = Math.max(maxRowH, b.h);
        }
        currentY += maxRowH;
      }

      const nextItems = prev.items.map(i => {
        const update = updatedMap.get(i.id);
        return update ? { ...i, ...update } : i;
      });

      setTimeout(() => adjustCanvasToContent(nextItems), 0);
      return { ...prev, items: nextItems };
    });
  };

  const alignTop = () => {
    pushHistory();
    setState(prev => {
      const selectedItems = [...prev.items.filter(i => prev.selection.includes(i.id))].sort((a, b) => a.posX - b.posX);
      if (selectedItems.length === 0) return prev;

      const minY = Math.min(...selectedItems.map(i => {
        const shp = prev.shps.find(s => s.id === i.shpId);
        const b = getBounds(shp, i.frameIndex);
        return i.posY + b.y;
      }));

      let currentX = Math.min(...selectedItems.map(i => {
        const shp = prev.shps.find(s => s.id === i.shpId);
        const b = getBounds(shp, i.frameIndex);
        return i.posX + b.x;
      }));
      
      const updatedMap = new Map();
      selectedItems.forEach(item => {
        const shp = prev.shps.find(s => s.id === item.shpId);
        const b = getBounds(shp, item.frameIndex);
        
        updatedMap.set(item.id, { 
          posX: currentX - b.x, 
          posY: minY - b.y 
        });
        currentX += b.w; 
      });

      return {
        ...prev,
        items: prev.items.map(i => updatedMap.has(i.id) ? { ...i, ...updatedMap.get(i.id) } : i)
      };
    });
  };

  const alignLeft = () => {
    pushHistory();
    setState(prev => {
      const selectedItems = [...prev.items.filter(i => prev.selection.includes(i.id))].sort((a, b) => a.posY - b.posY);
      if (selectedItems.length === 0) return prev;

      const minX = Math.min(...selectedItems.map(i => {
        const shp = prev.shps.find(s => s.id === i.shpId);
        const b = getBounds(shp, i.frameIndex);
        return i.posX + b.x;
      }));

      let currentY = Math.min(...selectedItems.map(i => {
        const shp = prev.shps.find(s => s.id === i.shpId);
        const b = getBounds(shp, i.frameIndex);
        return i.posY + b.y;
      }));
      
      const updatedMap = new Map();
      selectedItems.forEach(item => {
        const shp = prev.shps.find(s => s.id === item.shpId);
        const b = getBounds(shp, item.frameIndex);
        
        updatedMap.set(item.id, { 
          posX: minX - b.x, 
          posY: currentY - b.y 
        });
        currentY += b.h; 
      });

      return {
        ...prev,
        items: prev.items.map(i => updatedMap.has(i.id) ? { ...i, ...updatedMap.get(i.id) } : i)
      };
    });
  };

  const distributeH = () => {
    pushHistory();
    setState(prev => {
      const selectedItems = [...prev.items.filter(i => prev.selection.includes(i.id))].sort((a, b) => a.posX - b.posX);
      if (selectedItems.length < 2) return prev;

      const itemBounds = selectedItems.map(i => {
        const shp = prev.shps.find(s => s.id === i.shpId);
        return getBounds(shp, i.frameIndex);
      });

      const minX = selectedItems[0].posX + itemBounds[0].x;
      const lastItem = selectedItems[selectedItems.length - 1];
      const lastBounds = itemBounds[itemBounds.length - 1];
      const maxX = lastItem.posX + lastBounds.x + lastBounds.w;

      const totalContentWidth = itemBounds.reduce((acc, b) => acc + b.w, 0);
      const totalSpan = maxX - minX;
      const gap = (totalSpan - totalContentWidth) / (selectedItems.length - 1);

      let currentX = minX;
      const updatedMap = new Map();
      selectedItems.forEach((item, idx) => {
        const b = itemBounds[idx];
        updatedMap.set(item.id, { posX: currentX - b.x });
        currentX += b.w + gap;
      });

      return {
        ...prev,
        items: prev.items.map(i => updatedMap.has(i.id) ? { ...i, ...updatedMap.get(i.id) } : i)
      };
    });
  };

  const distributeV = () => {
    pushHistory();
    setState(prev => {
      const selectedItems = [...prev.items.filter(i => prev.selection.includes(i.id))].sort((a, b) => a.posY - b.posY);
      if (selectedItems.length < 2) return prev;

      const itemBounds = selectedItems.map(i => {
        const shp = prev.shps.find(s => s.id === i.shpId);
        return getBounds(shp, i.frameIndex);
      });

      const minY = selectedItems[0].posY + itemBounds[0].y;
      const lastItem = selectedItems[selectedItems.length - 1];
      const lastBounds = itemBounds[itemBounds.length - 1];
      const maxY = lastItem.posY + lastBounds.y + lastBounds.h;

      const totalContentHeight = itemBounds.reduce((acc, b) => acc + b.h, 0);
      const totalSpan = maxY - minY;
      const gap = (totalSpan - totalContentHeight) / (selectedItems.length - 1);

      let currentY = minY;
      const updatedMap = new Map();
      selectedItems.forEach((item, idx) => {
        const b = itemBounds[idx];
        updatedMap.set(item.id, { posY: currentY - b.y });
        currentY += b.h + gap;
      });

      return {
        ...prev,
        items: prev.items.map(i => updatedMap.has(i.id) ? { ...i, ...updatedMap.get(i.id) } : i)
      };
    });
  };

  const clearCanvas = () => {
    if (state.items.length === 0 && !bakedLayer) return;
    pushHistory();
    setState(prev => ({ ...prev, items: [], selection: [] }));
    setBakedLayer(null);
  };

  const handleRemoveAllAssets = () => {
    if (state.shps.length === 0 && state.items.length === 0) return;
    pushHistory();
    setState(prev => ({
      ...prev,
      shps: [],
      items: [],
      selection: []
    }));
    setBakedLayer(null);
  };

  const handleSaveProject = () => {
    exportProject(state);
  };

  const handleLoadProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.target.files?.[0];
    if (e.target) {
      e.target.value = '';
    }
    if (file) {
      try {
        const newState = await importProject(file);
        setState(newState);
      } catch (err) {
        alert("Failed to load project: " + err);
      }
    }
  };

  const bakeItems = (pastedImageData: ImageData) => {
    if (!state.palette) return;
    pushHistory();
    const pal = state.palette;
    
    const updatedShps = state.shps.map(shp => {
        const shpItems = state.items.filter(i => i.shpId === shp.id);
        if (shpItems.length === 0) return shp;

        const newFrames = shp.frames.map((frame, fIdx) => {
            const item = shpItems.find(i => i.frameIndex === fIdx);
            if (!item) return frame;

            const newIndices = new Uint8Array(frame.originalIndices);
            for (let y = 0; y < frame.height; y++) {
                for (let x = 0; x < frame.width; x++) {
                    const canvasX = Math.round(item.posX + x);
                    const canvasY = Math.round(item.posY + y);
                    
                    const originalIndex = frame.originalIndices[y * frame.width + x];
                    
                    if (state.useIndex1AsMask && originalIndex === 0) {
                        newIndices[y * frame.width + x] = 0;
                        continue;
                    }

                    if (canvasX >= 0 && canvasX < pastedImageData.width && 
                        canvasY >= 0 && canvasY < pastedImageData.height) {
                        
                        const pixelIdx = (canvasY * pastedImageData.width + canvasX) * 4;
                        const r = pastedImageData.data[pixelIdx];
                        const g = pastedImageData.data[pixelIdx + 1];
                        const b = pastedImageData.data[pixelIdx + 2];
                        const a = pastedImageData.data[pixelIdx + 3];

                        if (a > 128) {
                            if (r === 0 && g === 0 && b === 0) {
                                newIndices[y * frame.width + x] = 0;
                            } else {
                                newIndices[y * frame.width + x] = findNearestColor(r, g, b, pal);
                            }
                        } else if (state.overlayState?.removeOriginal) {
                            // If overlay is transparent and removeOriginal is true, make it transparent in SHP
                            newIndices[y * frame.width + x] = 0;
                        }
                    } else if (state.overlayState?.removeOriginal) {
                        // If outside overlay area and removeOriginal is true, make it transparent
                        newIndices[y * frame.width + x] = 0;
                    }
                }
            }
            return { ...frame, originalIndices: newIndices };
        });

        return { ...shp, frames: newFrames, version: Date.now() };
    });

    setState(prev => ({ ...prev, shps: updatedShps }));
    setBakedLayer(null);
  };

  const downloadAll = async () => {
    if (state.shps.length === 0) return;
    const zip = new JSZip();
    for (const shp of state.shps) {
      await new Promise(r => setTimeout(r, 0));
      const shpToExport = shp.hasShadows === false ? {
        ...shp,
        frames: shp.frames.slice(0, Math.floor(shp.frames.length / 2))
      } : shp;
      const buffer = writeShp(shpToExport);
      const filename = shp.name.toLowerCase().endsWith('.shp') ? shp.name : `${shp.name}.shp`;
      zip.file(filename, buffer);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = "shps_export.zip";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadSingle = (shpId: string) => {
    const shp = state.shps.find(s => s.id === shpId);
    if (!shp) return;
    const shpToExport = shp.hasShadows === false ? {
      ...shp,
      frames: shp.frames.slice(0, Math.floor(shp.frames.length / 2))
    } : shp;
    const filename = shp.name.toLowerCase().endsWith('.shp') ? shp.name : `${shp.name}.shp`;
    downloadShpFile(shpToExport, filename);
  };

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-neutral-900 overflow-hidden text-sm selection:bg-blue-500/30">
      {/* Top Banner / Tabs */}
      <div className="bg-neutral-950 border-b border-neutral-900 flex items-center justify-between px-2 lg:px-4 shrink-0 overflow-x-auto no-scrollbar relative z-30 shadow-md">
        <div className="flex items-center">
          <button 
            type="button"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSidebarOpen(true); }}
            className="lg:hidden p-3 text-neutral-400 hover:text-white mr-2 active:scale-95 transition-transform"
            aria-label="Toggle Sidebar"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>

          <div className="flex items-center gap-1">
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveTab('canvas'); }}
              className={`px-4 lg:px-6 py-3 lg:py-2 rounded-t-lg transition-all text-[11px] lg:text-xs font-black lg:font-bold tracking-widest uppercase shrink-0 ${activeTab === 'canvas' ? 'bg-neutral-900 text-blue-400 border-x border-t border-neutral-800' : 'text-neutral-500 hover:text-neutral-300'}`}
            >
              Canvas
            </button>
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveTab('resize'); }}
              className={`px-4 lg:px-6 py-3 lg:py-2 rounded-t-lg transition-all text-[11px] lg:text-xs font-black lg:font-bold tracking-widest uppercase shrink-0 ${activeTab === 'resize' ? 'bg-neutral-900 text-cyan-400 border-x border-t border-neutral-800' : 'text-neutral-500 hover:text-neutral-300'}`}
            >
              Resize
            </button>
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveTab('palette'); }}
              className={`px-4 lg:px-6 py-3 lg:py-2 rounded-t-lg transition-all text-[11px] lg:text-xs font-black lg:font-bold tracking-widest uppercase shrink-0 ${activeTab === 'palette' ? 'bg-neutral-900 text-emerald-400 border-x border-t border-neutral-800' : 'text-neutral-500 hover:text-neutral-300'}`}
            >
              Palette
            </button>
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveTab('recolor'); }}
              className={`px-4 lg:px-6 py-3 lg:py-2 rounded-t-lg transition-all text-[11px] lg:text-xs font-black lg:font-bold tracking-widest uppercase shrink-0 ${activeTab === 'recolor' ? 'bg-neutral-900 text-pink-400 border-x border-t border-neutral-800' : 'text-neutral-500 hover:text-neutral-300'}`}
            >
              Recolor
            </button>
            <button 
              type="button"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setActiveTab('gif'); }}
              className={`px-4 lg:px-6 py-3 lg:py-2 rounded-t-lg transition-all text-[11px] lg:text-xs font-black lg:font-bold tracking-widest uppercase shrink-0 ${activeTab === 'gif' ? 'bg-neutral-900 text-purple-400 border-x border-t border-neutral-800' : 'text-neutral-500 hover:text-neutral-300'}`}
            >
              Gif
            </button>
          </div>
        </div>

        <CompanyLogo />
      </div>

      <div className="flex-1 flex overflow-hidden relative">
      {isProcessing && (
        <div className="fixed inset-0 bg-black/60 z-[9999] flex flex-col items-center justify-center">
          <div className="p-8 bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl flex flex-col items-center gap-6">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-blue-600/20 rounded-full"></div>
              <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
            </div>
            <div className="text-center">
              <p className="text-white font-black tracking-widest text-sm uppercase mb-1">Loading Assets</p>
              <p className="text-neutral-500 text-[10px] uppercase font-bold">Please wait...</p>
            </div>
          </div>
        </div>
      )}

      <Sidebar 
          state={state} 
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onFileUpload={handleFileUpload} 
          onAddItem={addItemToCanvas}
          onAddMultiple={addMultipleItemsToCanvas}
          onPlaceAllFrames={placeAllFrames}
          onPlaceAllOfAll={placeAllFramesOfAllShps}
          onRemoveShpFrames={removeShpFramesFromCanvas}
          onDeleteShp={deleteShp}
          onRemoveAllAssets={handleRemoveAllAssets}
          onToggleShadows={toggleShpShadows}
          onToggleAllShadows={toggleAllShpShadows}
          onDownloadAll={downloadAll}
          onDownloadSingle={downloadSingle}
          setUseIndex1={(val) => setState(p => ({...p, useIndex1AsMask: val}))}
          setCanvasSize={(w, h) => setState(p => ({...p, canvasWidth: w, canvasHeight: h}))}
          onSelectRemotePalette={setRemotePalette}
          onSaveProject={handleSaveProject}
          onLoadProject={handleLoadProject}
          fileInputRef={fileInputRef}
          projectInputRef={projectInputRef}
        />
        
        <main className="relative flex-1 bg-[#151515] overflow-hidden flex flex-col">
          {activeTab === 'canvas' ? (
            <>
              <Toolbar 
                state={state}
                setState={setState}
                onUndo={handleUndo}
                onRedo={handleRedo}
                canUndo={(state.history?.length || 0) > 0}
                canRedo={(state.future?.length || 0) > 0}
                onStackGrid={stackInGrid}
                onAlignTop={alignTop}
                onAlignLeft={alignLeft}
                onDistributeH={distributeH}
                onDistributeV={distributeV}
                onClearCanvas={clearCanvas}
                hasSelection={state.selection.length > 0}
                hasItems={state.items.length > 0}
                hasBakedLayer={!!bakedLayer}
              />
              <CanvasArea 
                state={state} 
                setState={setState} 
                updateItem={updateItem}
                deleteSelected={deleteSelectedItems}
                bakedLayer={bakedLayer}
                setBakedLayer={setBakedLayer}
                onBake={bakeItems}
                pushHistory={pushHistory}
                handleUndo={handleUndo}
              />
            </>
          ) : activeTab === 'resize' ? (
            <ResizeTab 
              state={state}
              setState={setState}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={(state.history?.length || 0) > 0}
              canRedo={(state.future?.length || 0) > 0}
              pushHistory={pushHistory}
              onDownloadSingle={downloadSingle}
              onDownloadAll={downloadAll}
            />
          ) : activeTab === 'palette' ? (
            <PaletteTab 
              state={state}
              setState={setState}
              onConvert={batchConvertPalette}
              onDownloadAll={downloadAll}
            />
          ) : activeTab === 'recolor' ? (
            <RecolorTab 
              state={state}
              setState={setState}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={(state.history?.length || 0) > 0}
              canRedo={(state.future?.length || 0) > 0}
              pushHistory={pushHistory}
            />
          ) : activeTab === 'gif' ? (
            <GifTab state={state} setState={setState} />
          ) : null}
        </main>
      </div>
    </div>
  );
};

export default App;
