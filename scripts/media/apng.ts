import { crc32 } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

type Chunk = { type: string; data: Buffer };

function readChunks(png: Buffer): Chunk[] {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error("Not a PNG file.");
  const chunks: Chunk[] = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("latin1", offset + 4, offset + 8);
    chunks.push({ type, data: png.subarray(offset + 8, offset + 8 + length) });
    offset += 12 + length;
  }
  return chunks;
}

function chunk(type: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length, 0);
  header.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([header.subarray(4), data])) >>> 0);
  return Buffer.concat([header, data, crc]);
}

/**
 * Combines same-sized PNG screenshots into a looping animated PNG. Frames are
 * copied as already-compressed image data, so no pixel decoding is needed.
 */
export function encodeAnimatedPng(
  frames: readonly { png: Buffer; delayMs: number }[],
): Buffer {
  const first = frames[0];
  if (!first) throw new Error("An animation needs at least one frame.");
  const header = readChunks(first.png).find((item) => item.type === "IHDR");
  if (!header) throw new Error("PNG is missing IHDR.");
  const width = header.data.readUInt32BE(0);
  const height = header.data.readUInt32BE(4);

  const animationControl = Buffer.alloc(8);
  animationControl.writeUInt32BE(frames.length, 0);
  animationControl.writeUInt32BE(0, 4);
  const output = [SIGNATURE, chunk("IHDR", header.data)];
  output.push(chunk("acTL", animationControl));

  let sequence = 0;
  frames.forEach((frame, index) => {
    const chunks = readChunks(frame.png);
    const frameHeader = chunks.find((item) => item.type === "IHDR");
    if (!frameHeader?.data.equals(header.data))
      throw new Error(`Frame ${index} has a different size or color format.`);
    const control = Buffer.alloc(26);
    control.writeUInt32BE(sequence++, 0);
    control.writeUInt32BE(width, 4);
    control.writeUInt32BE(height, 8);
    control.writeUInt32BE(0, 12);
    control.writeUInt32BE(0, 16);
    control.writeUInt16BE(Math.min(frame.delayMs, 65_535), 20);
    control.writeUInt16BE(1000, 22);
    control.writeUInt8(0, 24);
    control.writeUInt8(0, 25);
    output.push(chunk("fcTL", control));
    for (const item of chunks) {
      if (item.type !== "IDAT") continue;
      if (index === 0) {
        output.push(chunk("IDAT", item.data));
      } else {
        const number = Buffer.alloc(4);
        number.writeUInt32BE(sequence++);
        output.push(chunk("fdAT", Buffer.concat([number, item.data])));
      }
    }
  });
  output.push(chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(output);
}
