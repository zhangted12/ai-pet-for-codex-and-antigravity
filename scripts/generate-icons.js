import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS_DIR = path.resolve(__dirname, '..');
const DEFAULT_ASSETS_DIR = path.join(WINDOWS_DIR, 'assets');
const DEFAULT_ICONS_DIR = path.join(DEFAULT_ASSETS_DIR, 'icons');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ICO_SIZES = [16, 32, 48, 64, 256];
const TRAY_SIZE = 64;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) {
      throw new Error(`Truncated PNG chunk: ${type}`);
    }
    const chunkData = buffer.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height) {
    throw new Error('PNG missing IHDR dimensions');
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace})`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const reconstructed = Buffer.alloc(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? reconstructed[rowOut + x - bpp] : 0;
      const b = y > 0 ? reconstructed[rowOut - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? reconstructed[rowOut - stride + x - bpp] : 0;
      const value = raw[rowIn + x];
      let outByte;
      if (filter === 0) outByte = value;
      else if (filter === 1) outByte = (value + a) & 0xff;
      else if (filter === 2) outByte = (value + b) & 0xff;
      else if (filter === 3) outByte = (value + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) outByte = (value + paethPredictor(a, b, c)) & 0xff;
      else throw new Error(`Unsupported PNG filter type: ${filter}`);
      reconstructed[rowOut + x] = outByte;
    }
  }

  if (colorType === 6) {
    return { width, height, data: reconstructed };
  }

  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < reconstructed.length; i += 3, j += 4) {
    rgba[j] = reconstructed[i];
    rgba[j + 1] = reconstructed[i + 1];
    rgba[j + 2] = reconstructed[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, data: rgba };
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

export function encodePng({ width, height, data }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    raw[rowOut] = 0; // filter: None
    data.copy(raw, rowOut + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createCanvas(width, height) {
  return { width, height, data: Buffer.alloc(width * height * 4) };
}

function alphaBlendOver(dst, src, dx = 0, dy = 0) {
  for (let sy = 0; sy < src.height; sy++) {
    const ty = sy + dy;
    if (ty < 0 || ty >= dst.height) continue;
    for (let sx = 0; sx < src.width; sx++) {
      const tx = sx + dx;
      if (tx < 0 || tx >= dst.width) continue;
      const si = (sy * src.width + sx) * 4;
      const sa = src.data[si + 3] / 255;
      if (sa <= 0) continue;

      const di = (ty * dst.width + tx) * 4;
      const da = dst.data[di + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;

      dst.data[di] = Math.round((src.data[si] * sa + dst.data[di] * da * (1 - sa)) / outA);
      dst.data[di + 1] = Math.round((src.data[si + 1] * sa + dst.data[di + 1] * da * (1 - sa)) / outA);
      dst.data[di + 2] = Math.round((src.data[si + 2] * sa + dst.data[di + 2] * da * (1 - sa)) / outA);
      dst.data[di + 3] = Math.round(outA * 255);
    }
  }
  return dst;
}

function findAlphaBounds(img, threshold = 8) {
  let minX = img.width;
  let minY = img.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width: img.width, height: img.height };
  }
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function cropImage(img, rect) {
  const out = createCanvas(rect.width, rect.height);
  for (let y = 0; y < rect.height; y++) {
    const srcStart = ((rect.y + y) * img.width + rect.x) * 4;
    const dstStart = y * rect.width * 4;
    img.data.copy(out.data, dstStart, srcStart, srcStart + rect.width * 4);
  }
  return out;
}

/**
 * High-quality premultiplied area/bilinear resizer for crisp icon downscaling.
 */
export function resizeRgba(src, targetW, targetH) {
  if (src.width === targetW && src.height === targetH) {
    return { width: targetW, height: targetH, data: Buffer.from(src.data) };
  }
  const out = createCanvas(targetW, targetH);
  const scaleX = src.width / targetW;
  const scaleY = src.height / targetH;

  for (let ty = 0; ty < targetH; ty++) {
    const sy0 = ty * scaleY;
    const sy1 = Math.min(src.height, (ty + 1) * scaleY);
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(src.height - 1, Math.ceil(sy1) - 1);

    for (let tx = 0; tx < targetW; tx++) {
      const sx0 = tx * scaleX;
      const sx1 = Math.min(src.width, (tx + 1) * scaleX);
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(src.width - 1, Math.ceil(sx1) - 1);

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let totalWeight = 0;

      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0);
          if (wx <= 0) continue;
          const weight = wx * wy;
          const idx = (sy * src.width + sx) * 4;
          const a = src.data[idx + 3] / 255;
          sumR += src.data[idx] * a * weight;
          sumG += src.data[idx + 1] * a * weight;
          sumB += src.data[idx + 2] * a * weight;
          sumA += a * weight;
          totalWeight += weight;
        }
      }

      const outIdx = (ty * targetW + tx) * 4;
      if (totalWeight > 0 && sumA > 1e-6) {
        const avgA = sumA / totalWeight;
        out.data[outIdx] = Math.min(255, Math.round(sumR / sumA));
        out.data[outIdx + 1] = Math.min(255, Math.round(sumG / sumA));
        out.data[outIdx + 2] = Math.min(255, Math.round(sumB / sumA));
        out.data[outIdx + 3] = Math.min(255, Math.round(avgA * 255));
      }
    }
  }
  return out;
}

function fitOntoSquare(img, size, paddingRatio = 0.04) {
  const cropped = cropImage(img, findAlphaBounds(img));
  const inner = Math.max(1, Math.round(size * (1 - paddingRatio * 2)));
  const scale = Math.min(inner / cropped.width, inner / cropped.height);
  const w = Math.max(1, Math.round(cropped.width * scale));
  const h = Math.max(1, Math.round(cropped.height * scale));
  const resized = resizeRgba(cropped, w, h);
  const canvas = createCanvas(size, size);
  const dx = Math.floor((size - w) / 2);
  const dy = Math.floor((size - h) / 2);
  return alphaBlendOver(canvas, resized, dx, dy);
}

function loadCharacterComposite(petDir, layerNames) {
  let canvas = null;
  for (const name of layerNames) {
    const filePath = path.join(petDir, `${name}.png`);
    if (!fs.existsSync(filePath)) continue;
    const layer = decodePng(fs.readFileSync(filePath));
    if (!canvas) {
      canvas = createCanvas(layer.width, layer.height);
    }
    alphaBlendOver(canvas, layer, 0, 0);
  }
  if (!canvas) {
    throw new Error(`No icon source PNGs found in ${petDir}`);
  }
  return canvas;
}

function composeDualIcon(codexImg, geminiImg, size = 256) {
  const canvas = createCanvas(size, size);
  const leftCrop = cropImage(codexImg, findAlphaBounds(codexImg));
  const rightCrop = cropImage(geminiImg, findAlphaBounds(geminiImg));

  // Normalize both characters to equal relative height, then fit their paired width + height inside padded canvas.
  const leftAspect = leftCrop.width / leftCrop.height;
  const rightAspect = rightCrop.width / rightCrop.height;
  const overlapRatio = 0.24; // fraction of height they overlap horizontally
  const totalWidthRatio = leftAspect + rightAspect - overlapRatio;

  const pad = Math.round(size * 0.03);
  const availW = size - pad * 2;
  const availH = size - pad * 2;
  const targetH = Math.max(1, Math.floor(Math.min(availH * 0.88, availW / totalWidthRatio)));

  const leftResized = resizeRgba(
    leftCrop,
    Math.max(1, Math.round(targetH * leftAspect)),
    targetH,
  );
  const rightResized = resizeRgba(
    rightCrop,
    Math.max(1, Math.round(targetH * rightAspect)),
    targetH,
  );

  const overlap = Math.round(targetH * overlapRatio);
  const combinedW = leftResized.width + rightResized.width - overlap;
  const startX = Math.floor((size - combinedW) / 2);
  const leftY = Math.floor((size - leftResized.height) / 2) - Math.round(size * 0.02);
  const rightY = Math.floor((size - rightResized.height) / 2) + Math.round(size * 0.03);

  alphaBlendOver(canvas, leftResized, startX, leftY);
  alphaBlendOver(canvas, rightResized, startX + leftResized.width - overlap, rightY);
  return canvas;
}

/**
 * Encodes a 32-bit BGRA BMP DIB + 1-bit AND mask for Windows ICO entries (<256px).
 */
function encodeIcoBmpDib(img) {
  const { width, height, data } = img;
  const headerSize = 40;
  const xorSize = width * height * 4;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;
  const buf = Buffer.alloc(headerSize + xorSize + andSize);

  buf.writeUInt32LE(headerSize, 0);      // biSize
  buf.writeInt32LE(width, 4);            // biWidth
  buf.writeInt32LE(height * 2, 8);       // biHeight (XOR + AND)
  buf.writeUInt16LE(1, 12);              // biPlanes
  buf.writeUInt16LE(32, 14);             // biBitCount
  buf.writeUInt32LE(0, 16);              // biCompression (BI_RGB)
  buf.writeUInt32LE(xorSize + andSize, 20); // biSizeImage

  // Bottom-up BGRA pixel array
  let pixelOffset = headerSize;
  for (let y = height - 1; y >= 0; y--) {
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      buf[pixelOffset] = data[si + 2];     // B
      buf[pixelOffset + 1] = data[si + 1]; // G
      buf[pixelOffset + 2] = data[si];     // R
      buf[pixelOffset + 3] = data[si + 3]; // A
      pixelOffset += 4;
    }
  }

  // Bottom-up 1-bit transparency AND mask
  const andBase = headerSize + xorSize;
  for (let y = height - 1; y >= 0; y--) {
    const rowOffset = andBase + (height - 1 - y) * andRowBytes;
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha < 128) {
        buf[rowOffset + (x >> 3)] |= (0x80 >> (x & 7));
      }
    }
  }

  return buf;
}

/**
 * Builds a multi-resolution Windows .ico file (BMP DIB for <=64px, PNG for 256px).
 */
export function buildIcoFromRgba(baseImg, sizes = ICO_SIZES) {
  const entries = sizes.map((size) => {
    const resized = resizeRgba(baseImg, size, size);
    const payload = size >= 256 ? encodePng(resized) : encodeIcoBmpDib(resized);
    return { size, payload };
  });

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);              // reserved
  header.writeUInt16LE(1, 2);              // type = 1 (ICON)
  header.writeUInt16LE(entries.length, 4); // image count

  const dirEntries = [];
  let imageOffset = 6 + entries.length * 16;

  for (const { size, payload } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size; // width (0 means 256)
    entry[1] = size >= 256 ? 0 : size; // height (0 means 256)
    entry[2] = 0;                      // color palette count
    entry[3] = 0;                      // reserved
    entry.writeUInt16LE(1, 4);         // color planes
    entry.writeUInt16LE(32, 6);        // bits per pixel
    entry.writeUInt32LE(payload.length, 8);
    entry.writeUInt32LE(imageOffset, 12);
    dirEntries.push(entry);
    imageOffset += payload.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.payload)]);
}

export function generateIcons({ assetsDir = DEFAULT_ASSETS_DIR, iconsDir = DEFAULT_ICONS_DIR } = {}) {
  fs.mkdirSync(iconsDir, { recursive: true });

  const codexDir = path.join(assetsDir, 'codex');
  const geminiDir = path.join(assetsDir, 'antigravity');

  const codexComposite = loadCharacterComposite(codexDir, [
    'wing_left',
    'wing_right',
    'tail',
    'body_idle',
    'ahoge',
  ]);
  const geminiComposite = loadCharacterComposite(geminiDir, [
    'tail',
    'body_idle',
    'ahoge',
  ]);

  const masterIcons = {
    gpt: fitOntoSquare(codexComposite, 256, 0.04),
    gemini: fitOntoSquare(geminiComposite, 256, 0.04),
    both: composeDualIcon(codexComposite, geminiComposite, 256),
  };

  const written = [];
  for (const [flavorId, master] of Object.entries(masterIcons)) {
    const trayPngPath = path.join(iconsDir, `tray-${flavorId}.png`);
    const appIcoPath = path.join(iconsDir, `app-${flavorId}.ico`);

    const trayImg = resizeRgba(master, TRAY_SIZE, TRAY_SIZE);
    fs.writeFileSync(trayPngPath, encodePng(trayImg));
    fs.writeFileSync(appIcoPath, buildIcoFromRgba(master, ICO_SIZES));
    written.push(trayPngPath, appIcoPath);
  }

  return written;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const files = generateIcons();
  for (const file of files) {
    console.log(`Generated ${path.relative(WINDOWS_DIR, file)}`);
  }
}
