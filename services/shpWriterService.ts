export interface ShpWriteFrame {
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    width?: number;
    height?: number;
    flags?: number;
    fileOffset?: number;
    data?: Uint8Array;
    originalIndices?: Uint8Array;
    compression?: number;
    contentBounds?: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface ShpWriteFile {
    width: number;
    height: number;
    frames: ShpWriteFrame[];
    name?: string;
    type?: string;
    sourceType?: string;
}

export interface ShpWriteOptions {
    autoCrop?: boolean;
}

/**
 * Scans frame data for non-transparent pixels and crops margins.
 * Stores crop offsets in frame.x and frame.y to prevent drifting.
 * Safely handles completely blank frames by generating a 1x1 zero frame.
 */
export function cropFrameToBounds(
    rawData: Uint8Array,
    rawW: number,
    rawH: number,
    originalOffsetX: number = 0,
    originalOffsetY: number = 0
): { x: number; y: number; w: number; h: number; data: Uint8Array } {
    let minX = rawW;
    let minY = rawH;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < rawH; y++) {
        const rowOff = y * rawW;
        for (let x = 0; x < rawW; x++) {
            if (rawData[rowOff + x] !== 0) {
                if (x < minX) minX = x;
                if (y < minY) minY = y;
                if (x > maxX) maxX = x;
                if (y > maxY) maxY = y;
            }
        }
    }

    // Blank frame: safe 1x1 with single zero byte
    if (maxX === -1) {
        return {
            x: Math.max(0, originalOffsetX),
            y: Math.max(0, originalOffsetY),
            w: 1,
            h: 1,
            data: new Uint8Array([0])
        };
    }

    const croppedW = maxX - minX + 1;
    const croppedH = maxY - minY + 1;
    const croppedX = originalOffsetX + minX;
    const croppedY = originalOffsetY + minY;

    const croppedData = new Uint8Array(croppedW * croppedH);
    for (let y = 0; y < croppedH; y++) {
        const srcOff = (minY + y) * rawW + minX;
        const dstOff = y * croppedW;
        for (let x = 0; x < croppedW; x++) {
            croppedData[dstOff + x] = rawData[srcOff + x];
        }
    }

    return {
        x: croppedX,
        y: croppedY,
        w: croppedW,
        h: croppedH,
        data: croppedData
    };
}

/**
 * Encodes indexed palette pixels into Format 80 RLE Zero row slices.
 * Caps zero-run counters strictly at 255.
 * Line length includes the 2-byte header prefix.
 */
export function encodeRLEZero(indices: Uint8Array, w: number, h: number): Uint8Array {
    if (w <= 0 || h <= 0 || !indices || indices.length === 0) {
        return new Uint8Array([4, 0, 0, 1]);
    }

    let safeIndices = indices;
    if (indices.length < w * h) {
        safeIndices = new Uint8Array(w * h);
        safeIndices.set(indices);
    }

    const lines: Uint8Array[] = [];
    let totalPayloadSize = 0;

    for (let y = 0; y < h; y++) {
        const lineBytes: number[] = [];
        let x = 0;
        const lineOffset = y * w;

        while (x < w) {
            const val = safeIndices[lineOffset + x];
            if (val === 0) {
                let count = 0;
                while (x < w && safeIndices[lineOffset + x] === 0 && count < 255) {
                    count++;
                    x++;
                }
                lineBytes.push(0);
                lineBytes.push(count);
            } else {
                lineBytes.push(val);
                x++;
            }
        }

        const lineLen = lineBytes.length + 2;
        const lineBuffer = new Uint8Array(lineLen);
        lineBuffer[0] = lineLen & 0xFF;
        lineBuffer[1] = (lineLen >> 8) & 0xFF;
        for (let i = 0; i < lineBytes.length; i++) {
            lineBuffer[2 + i] = lineBytes[i];
        }

        lines.push(lineBuffer);
        totalPayloadSize += lineLen;
    }

    const output = new Uint8Array(totalPayloadSize);
    let ptr = 0;
    for (const ln of lines) {
        output.set(ln, ptr);
        ptr += ln.length;
    }
    return output;
}

/**
 * Serializes frames into a valid TS/RA2 Format 80 SHP binary file.
 * Little-Endian byte order throughout.
 * Stabilizes offsets and prevents negative offset wrap-around.
 */
export function writeShp(
    shp: ShpWriteFile | { width: number; height: number; frames: any[] },
    options: ShpWriteOptions = {}
): ArrayBuffer {
    const rawFrames = shp.frames || [];
    const numFrames = rawFrames.length;

    if (numFrames === 0) {
        const emptyBuf = new ArrayBuffer(8);
        const dv = new DataView(emptyBuf);
        dv.setUint16(0, 0, true);
        dv.setUint16(2, Math.max(1, shp.width || 1), true);
        dv.setUint16(4, Math.max(1, shp.height || 1), true);
        dv.setUint16(6, 0, true);
        return emptyBuf;
    }

    // Step 1: Sanitize frames, dimensions, and arrays
    const sanitizedFrames = rawFrames.map(f => {
        let x = Math.round(f.x || 0);
        let y = Math.round(f.y || 0);
        let w = Math.round(f.width ?? f.w ?? 0);
        let h = Math.round(f.height ?? f.h ?? 0);
        let data = f.originalIndices ?? f.data;

        if (w <= 0 || h <= 0 || !data || data.length === 0) {
            w = 1;
            h = 1;
            data = new Uint8Array([0]);
        } else if (data.length !== w * h) {
            const safe = new Uint8Array(w * h);
            safe.set(data.subarray(0, Math.min(data.length, w * h)));
            data = safe;
        }

        if (options.autoCrop) {
            const cropped = cropFrameToBounds(data, w, h, x, y);
            x = cropped.x;
            y = cropped.y;
            w = cropped.w;
            h = cropped.h;
            data = cropped.data;
        }

        return { x, y, w, h, data };
    });

    // Step 2: Prevent negative coordinate wrap-around in uint16
    let minOffsetX = 0;
    let minOffsetY = 0;
    for (const f of sanitizedFrames) {
        if (f.x < minOffsetX) minOffsetX = f.x;
        if (f.y < minOffsetY) minOffsetY = f.y;
    }

    let globalWidth = (shp.width !== undefined && shp.width > 0) ? Math.round(shp.width) : 0;
    let globalHeight = (shp.height !== undefined && shp.height > 0) ? Math.round(shp.height) : 0;

    if (minOffsetX < 0 || minOffsetY < 0) {
        const shiftX = minOffsetX < 0 ? -minOffsetX : 0;
        const shiftY = minOffsetY < 0 ? -minOffsetY : 0;
        sanitizedFrames.forEach(f => {
            f.x += shiftX;
            f.y += shiftY;
        });
        if (globalWidth > 0) globalWidth += shiftX;
        if (globalHeight > 0) globalHeight += shiftY;
    }

    // Step 3: Only if global dimensions were not specified, calculate from frame boundaries
    if (globalWidth <= 0 || globalHeight <= 0) {
        for (const f of sanitizedFrames) {
            globalWidth = Math.max(globalWidth, f.x + f.w);
            globalHeight = Math.max(globalHeight, f.y + f.h);
        }
    }

    globalWidth = Math.min(65535, Math.max(1, globalWidth));
    globalHeight = Math.min(65535, Math.max(1, globalHeight));

    // Step 4: Pre-encode frames and compute total payload
    const encodedFrames: Uint8Array[] = [];
    let dataPayloadSize = 0;
    for (const f of sanitizedFrames) {
        const encoded = encodeRLEZero(f.data, f.w, f.h);
        encodedFrames.push(encoded);
        dataPayloadSize += encoded.length;
    }

    // Step 5: Allocate buffer and write headers
    const baseHeaderSize = 8;
    const frameHeadersSize = numFrames * 24;
    const totalSize = baseHeaderSize + frameHeadersSize + dataPayloadSize;

    const buffer = new ArrayBuffer(totalSize);
    const dv = new DataView(buffer);
    const u8 = new Uint8Array(buffer);

    // Global Header
    dv.setUint16(0, 0, true);              // Header type (0)
    dv.setUint16(2, globalWidth, true);    // Global width
    dv.setUint16(4, globalHeight, true);   // Global height
    dv.setUint16(6, numFrames, true);      // Frame count

    let currentDataOffset = baseHeaderSize + frameHeadersSize;

    // Frame Headers and Payloads
    for (let i = 0; i < numFrames; i++) {
        const f = sanitizedFrames[i];
        const hOffset = baseHeaderSize + (i * 24);
        const encoded = encodedFrames[i];

        dv.setUint16(hOffset, Math.min(65535, Math.max(0, f.x)), true);
        dv.setUint16(hOffset + 2, Math.min(65535, Math.max(0, f.y)), true);
        dv.setUint16(hOffset + 4, Math.min(65535, Math.max(1, f.w)), true);
        dv.setUint16(hOffset + 6, Math.min(65535, Math.max(1, f.h)), true);
        dv.setUint32(hOffset + 8, 3, true);                    // Format 80 RLE Zero
        dv.setUint32(hOffset + 12, 0, true);                   // Reserved
        dv.setUint32(hOffset + 16, 0, true);                   // Reserved / Radar
        dv.setUint32(hOffset + 20, currentDataOffset, true);   // Absolute file offset

        u8.set(encoded, currentDataOffset);
        currentDataOffset += encoded.length;
    }

    return buffer;
}

/**
 * Triggers a browser download of an SHP file.
 */
export function downloadShpFile(
    shp: ShpWriteFile | { width: number; height: number; frames: any[]; name?: string },
    filename?: string
): void {
    const buffer = writeShp(shp);
    const blob = new Blob([buffer], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    let outName = filename || (shp as any).name || 'export.shp';
    if (!outName.toLowerCase().endsWith('.shp')) outName += '.shp';
    a.href = url;
    a.download = outName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
