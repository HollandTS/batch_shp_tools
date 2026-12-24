import { EditorState, ShpData } from '../types';

export function cloneShp(shp: ShpData): ShpData {
  return {
    ...shp,
    frames: shp.frames.map(frame => ({
      ...frame,
      originalIndices: new Uint8Array(frame.originalIndices)
    }))
  };
}

export function cloneEditorState(state: EditorState): Omit<EditorState, 'history' | 'future'> {
  const { history, future, ...rest } = state;
  return {
    ...rest,
    shps: rest.shps.map(cloneShp),
    palette: rest.palette ? rest.palette.map(c => ({ ...c })) : null,
    targetPalette: rest.targetPalette ? rest.targetPalette.map(c => ({ ...c })) : null,
    items: rest.items.map(item => ({ ...item })),
    selection: [...rest.selection],
    recolorState: rest.recolorState ? JSON.parse(JSON.stringify(rest.recolorState)) : undefined,
    overlayState: rest.overlayState ? JSON.parse(JSON.stringify(rest.overlayState)) : undefined
  };
}
