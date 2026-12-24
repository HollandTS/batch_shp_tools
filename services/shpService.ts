
import { writeShp, cropFrameToBounds, encodeRLEZero, downloadShpFile } from './shpWriterService';

export { writeShp, cropFrameToBounds, encodeRLEZero, downloadShpFile };

export class ShpFormat80 {
    static parse(buffer: ArrayBuffer): { width: number, height: number, frames: any[] } {
        const dv = new DataView(buffer);
        const type = dv.getUint16(0, true);
        
        if (type !== 0) console.warn("SHP Warning: Header Type is not 0");

        const width = dv.getUint16(2, true);
        const height = dv.getUint16(4, true);
        const numImages = dv.getUint16(6, true);

        if (width === 0 || height === 0 || numImages === 0) throw new Error("Invalid SHP Dimensions");

        let curHeaderOffset = 8;
        const frameHeaders = [];
        
        for (let i = 0; i < numImages; i++) {
            const x = dv.getUint16(curHeaderOffset, true);
            const y = dv.getUint16(curHeaderOffset + 2, true);
            const w = dv.getUint16(curHeaderOffset + 4, true);
            const h = dv.getUint16(curHeaderOffset + 6, true);
            const flags = dv.getUint32(curHeaderOffset + 8, true);
            const compression = flags & 0x03;
            const dataOffset = dv.getUint32(curHeaderOffset + 20, true);

            frameHeaders.push({ x, y, w, h, compression, dataOffset });
            curHeaderOffset += 24;
        }

        const u8 = new Uint8Array(buffer);
        const frames = [];

        for (let i = 0; i < numImages; i++) {
            const fh = frameHeaders[i];
            
            if (fh.w === 0 || fh.h === 0) {
                frames.push({
                    width: 1, height: 1, x: fh.x, y: fh.y,
                    originalIndices: new Uint8Array([0]), compression: fh.compression,
                    contentBounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 }
                });
                continue;
            }

            let frameData: Uint8Array;
            const isRLE = (fh.compression & 2) !== 0;

            if (!isRLE) {
                frameData = u8.subarray(fh.dataOffset, fh.dataOffset + (fh.w * fh.h));
            } else {
                frameData = ShpFormat80.decodeRLEZero(u8, fh.dataOffset, fh.w, fh.h);
            }

            // Pre-calculate content bounds
            let minX = fh.w, minY = fh.h, maxX = -1, maxY = -1;
            for (let j = 0; j < frameData.length; j++) {
                if (frameData[j] !== 0) {
                    const px = j % fh.w;
                    const py = Math.floor(j / fh.w);
                    if (px < minX) minX = px;
                    if (py < minY) minY = py;
                    if (px > maxX) maxX = px;
                    if (py > maxY) maxY = py;
                }
            }

            frames.push({
                width: fh.w, height: fh.h, x: fh.x, y: fh.y,
                originalIndices: frameData, compression: fh.compression,
                contentBounds: (maxX === -1) 
                    ? { minX: 0, minY: 0, maxX: 0, maxY: 0 } 
                    : { minX, minY, maxX, maxY }
            });
        }
        return { width, height, frames };
    }

    static decodeRLEZero(fileData: Uint8Array, dataOffset: number, w: number, h: number): Uint8Array {
        const out = new Uint8Array(w * h);
        out.fill(0);

        let currentReadOffset = 0;
        const totalLen = fileData.length;

        for (let y = 0; y < h; y++) {
            const lineStart = dataOffset + currentReadOffset;
            if (lineStart + 2 > totalLen) break;

            const lineLen = fileData[lineStart] | (fileData[lineStart + 1] << 8);
            if (lineLen < 2 || lineStart + lineLen > totalLen) break;

            let curByte = 2;
            let x = 0;
            const lineOffset = y * w;

            while (curByte < lineLen && x < w) {
                const val = fileData[lineStart + curByte];
                if (val === 0) {
                    if (curByte + 1 >= lineLen) break;
                    let count = fileData[lineStart + curByte + 1];
                    curByte += 2;
                    x += count;
                } else {
                    out[lineOffset + x] = val;
                    x++;
                    curByte++;
                }
            }
            currentReadOffset += lineLen;
        }
        return out;
    }

    static encode(images: any[], explicitWidth?: number, explicitHeight?: number, type = 3): ArrayBuffer {
        return writeShp({
            width: explicitWidth ?? 1,
            height: explicitHeight ?? 1,
            frames: images
        });
    }

    static encodeRLEZero(indices: Uint8Array, w: number, h: number): Uint8Array {
        return encodeRLEZero(indices, w, h);
    }
}
