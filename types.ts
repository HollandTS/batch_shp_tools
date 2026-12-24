
export interface RGB {
  r: number;
  g: number;
  b: number;
}

export type Palette = RGB[];

export interface ShpFrame {
  width: number;
  height: number;
  x: number;
  y: number;
  compression: number;
  originalIndices: Uint8Array;
  contentBounds: { minX: number, minY: number, maxX: number, maxY: number };
}

export interface ShpData {
  id: string;
  name: string;
  width: number;
  height: number;
  frames: ShpFrame[];
  version: number; 
  hasShadows?: boolean; // New property to track shadow presence
  disableRecolor?: boolean;
  individualEdit?: boolean;
}

export interface CanvasItem {
  id: string;
  shpId: string;
  frameIndex: number;
  posX: number;
  posY: number;
  zIndex: number;
}

export interface OutlineState {
  enabled: boolean;
  mode: 'outer' | 'inner'; // 'outer' = expand 1px border, 'inner' = darken existing outer edge
  colorSource: 'custom' | 'darkened' | 'palette';
  customColor: string; // hex string e.g. '#000000'
  brightness: number; // 0% to 200%, default 50%
  paletteSnap: boolean; // Snap resulting outline color to nearest palette color
  useColorRange: boolean;
  rangeStart: number; // 0
  rangeEnd: number; // 255
  diagonals: boolean; // include 8-neighbor diagonals for 1px outline
}

export interface RecolorState {
  sharpness: number;
  hue: number;
  saturation: number;
  brightness: number;
  contrast: number;
  paletteView: boolean;
  reducedView: boolean;
  ingameView?: boolean;
  zoom?: number;
  bgImage?: string | null;
  bgOffsetX?: number;
  bgOffsetY?: number;
  ignoredColors: number[];
  selectiveColors: number[];
  activeTab?: 'recolor' | 'outlining';
  outline?: OutlineState;
}

export interface EditorState {
  shps: ShpData[];
  palette: Palette | null;
  paletteName: string | null;
  targetPalette: Palette | null;
  targetPaletteName: string | null;
  items: CanvasItem[];
  selection: string[];
  useIndex1AsMask: boolean;
  canvasWidth: number;
  canvasHeight: number;
  snapOverlap: boolean;
  showGrid: boolean;
  gridSize: number;
  recolorState?: RecolorState;
  overlayState?: {
    offset: { x: number, y: number };
    size: { w: number, h: number };
    opacity: number;
    mode: 'translucent' | 'dissolve';
    sharpness: number;
    hue: number;
    saturation: number;
    brightness: number;
    contrast: number;
    bgRemoveColor: { r: number, g: number, b: number } | null;
    bgRemoveTolerance: number;
    bgRemoveDesaturate: number;
    removeOriginal: boolean;
    paletteView: boolean;
  };
  history?: Omit<EditorState, 'history' | 'future'>[];
  future?: Omit<EditorState, 'history' | 'future'>[];
}
