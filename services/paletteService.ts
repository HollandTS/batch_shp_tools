
import { RGB } from '../types';

export const DEFAULT_PALETTE: RGB[] = new Array(256).fill(0).map((_, i) => ({ r: i, g: i, b: i }));

export function parsePaletteBuffer(buffer: ArrayBuffer): RGB[] {
    const palette: RGB[] = new Array(256).fill({ r: 0, g: 0, b: 0 });

    const txt = new TextDecoder().decode(buffer);
    if (txt.startsWith("JASC-PAL")) {
        const lines = txt.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
        let pIdx = 0;
        for (let i = 3; i < lines.length && pIdx < 256; i++) {
            const parts = lines[i].split(/\s+/);
            if (parts.length >= 3) {
                const r = parseInt(parts[0]);
                const g = parseInt(parts[1]);
                const b = parseInt(parts[2]);
                if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
                    palette[pIdx] = { r, g, b };
                    pIdx++;
                }
            }
        }
        return palette;
    } 
    
    if (buffer.byteLength === 768) {
        const view = new Uint8Array(buffer);
        for (let i = 0; i < 256; i++) {
            const r = view[i * 3] * 4;
            const g = view[i * 3 + 1] * 4;
            const b = view[i * 3 + 2] * 4;
            palette[i] = { r, g, b };
        }
        return palette;
    }

    throw new Error("Unknown palette format. Expected JASC-PAL or 768-byte binary.");
}

export function findNearestColor(r: number, g: number, b: number, palette: RGB[]): number {
    let minDist = Infinity;
    let index = 1; // Preserve index 0 strictly as transparency mask
    const maxLen = Math.min(256, palette.length);
    for (let i = 1; i < maxLen; i++) {
        const color = palette[i];
        if (!color) continue;
        const dist = (r - color.r) ** 2 + (g - color.g) ** 2 + (b - color.b) ** 2;
        if (dist < minDist) {
            if (dist === 0) return i;
            minDist = dist;
            index = i;
        }
    }
    return index;
}
