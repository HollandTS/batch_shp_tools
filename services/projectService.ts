
import { EditorState, ShpData } from '../types';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function exportProject(state: EditorState) {
  const serializedShps = state.shps.map(shp => ({
    ...shp,
    frames: shp.frames.map(f => ({
      ...f,
      originalIndices: uint8ArrayToBase64(f.originalIndices)
    }))
  }));

  const projectData = {
    version: '1.0',
    state: {
      ...state,
      shps: serializedShps,
      selection: [] // Clear selection on save
    }
  };

  const blob = new Blob([JSON.stringify(projectData)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `project_${state.paletteName || 'untitled'}_${new Date().getTime()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importProject(file: File): Promise<EditorState> {
  const text = await file.text();
  const data = JSON.parse(text);
  
  if (!data.state) throw new Error("Invalid project file");

  const restoredShps: ShpData[] = data.state.shps.map((shp: any) => ({
    ...shp,
    frames: shp.frames.map((f: any) => ({
      ...f,
      originalIndices: base64ToUint8Array(f.originalIndices)
    }))
  }));

  return {
    ...data.state,
    shps: restoredShps
  };
}
