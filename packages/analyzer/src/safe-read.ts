import { constants } from "node:fs";
import { open } from "node:fs/promises";

export class UnsafeFileError extends Error {
  constructor(
    readonly code: "not-regular-file" | "file-too-large",
    message: string,
  ) {
    super(message);
    this.name = "UnsafeFileError";
  }
}

// O_NOFOLLOW is unavailable on Windows; the scanner's lstat-based symlink
// policy still applies there.
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;
const NON_BLOCKING = constants.O_NONBLOCK ?? 0;

/**
 * Reads repository text without following a final symbolic link, without
 * blocking on FIFOs or devices, and without reading past `maxBytes`. Files can
 * change between scanning and reading, so every read re-checks these limits.
 */
export async function readRepositoryText(
  absolutePath: string,
  maxBytes: number,
): Promise<string> {
  const handle = await open(
    absolutePath,
    constants.O_RDONLY | NO_FOLLOW | NON_BLOCKING,
  );
  try {
    const stats = await handle.stat();
    if (!stats.isFile())
      throw new UnsafeFileError(
        "not-regular-file",
        "Only regular files are read.",
      );
    if (stats.size > maxBytes)
      throw new UnsafeFileError(
        "file-too-large",
        `File exceeds the ${maxBytes.toLocaleString()} byte limit.`,
      );
    const buffer = Buffer.alloc(Math.min(stats.size, maxBytes) + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(
        buffer,
        length,
        buffer.length - length,
        length,
      );
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length > maxBytes)
      throw new UnsafeFileError(
        "file-too-large",
        `File exceeds the ${maxBytes.toLocaleString()} byte limit.`,
      );
    return buffer.subarray(0, length).toString("utf8");
  } finally {
    await handle.close();
  }
}

/** Manifests and TypeScript configs share the default per-file scan limit. */
export const CONFIG_FILE_BYTES = 1_500_000;
