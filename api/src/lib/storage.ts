import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Response } from 'express';

export class FileTooLargeError extends Error {
  constructor() {
    super('File is too large');
    this.name = 'FileTooLargeError';
  }
}

/** How much of an oversized upload is read and discarded before the connection is cut. */
export const DRAIN_BYTES = 8 * 1024 * 1024;

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9.-]{0,120}$/;

/**
 * Uploaded files on persistent disk, one folder per academy. Names on disk are generated here
 * (a UUID plus a known extension), so nothing a user typed ever becomes part of a path.
 */
export function createStorage(root: string) {
  const base = path.resolve(root);

  function resolve(academyId: string, storedName: string): string {
    if (!SAFE_SEGMENT.test(academyId) || !SAFE_SEGMENT.test(storedName)) {
      throw new Error('Unsafe storage path');
    }
    const full = path.join(base, academyId, storedName);
    if (!full.startsWith(base + path.sep)) throw new Error('Unsafe storage path');
    return full;
  }

  return {
    resolve,

    /** Streams the upload to disk, stopping (and removing the partial file) past `maxBytes`. */
    async save(academyId: string, extension: string, source: Readable, maxBytes: number) {
      const storedName = `${randomUUID()}.${extension}`;
      const target = resolve(academyId, storedName);
      await mkdir(path.dirname(target), { recursive: true });

      // Past the limit the rest of the body is read and thrown away (up to DRAIN_BYTES more),
      // so the client receives a proper "too large" answer instead of a dropped connection.
      let sizeBytes = 0;
      let tooLarge = false;
      try {
        await pipeline(
          source,
          async function* (chunks: AsyncIterable<Buffer>) {
            for await (const chunk of chunks) {
              sizeBytes += chunk.length;
              if (sizeBytes > maxBytes + DRAIN_BYTES) throw new FileTooLargeError();
              if (sizeBytes > maxBytes) tooLarge = true;
              else yield chunk;
            }
          },
          createWriteStream(target, { flags: 'wx' }),
        );
      } catch (error) {
        await rm(target, { force: true });
        throw error;
      }
      if (tooLarge) {
        await rm(target, { force: true });
        throw new FileTooLargeError();
      }
      return { storedName, sizeBytes };
    },

    async remove(academyId: string, storedName: string): Promise<void> {
      await rm(resolve(academyId, storedName), { force: true });
    },
  };
}

export type Storage = ReturnType<typeof createStorage>;

/** Types a browser can show in place; everything else is offered as a download. */
const INLINE_TYPES = /^(image\/|video\/|audio\/|application\/pdf$)/;

/**
 * Streams a stored file to the client. The caller has already decided the user may have it.
 * Resolves when the file was sent, rejects when it is missing from disk.
 */
export function sendStoredFile(
  res: Response,
  absolutePath: string,
  file: { mimeType: string; name: string },
  /** Public files (website pictures) may be cached and embedded by anyone; everything else is private. */
  { isPublic = false }: { isPublic?: boolean } = {},
): Promise<void> {
  const disposition = INLINE_TYPES.test(file.mimeType) ? 'inline' : 'attachment';
  // The portals are other origins of the same site and embed these files.
  res.setHeader('Cross-Origin-Resource-Policy', isPublic ? 'cross-origin' : 'same-site');
  // Only inert types are ever stored, and the type is fixed here with nosniff set globally.
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Cache-Control', isPublic ? 'public, max-age=31536000, immutable' : 'private, max-age=300');
  res.setHeader('Content-Type', file.mimeType);
  res.setHeader('Content-Disposition', `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  return new Promise<void>((resolve, reject) => {
    res.sendFile(absolutePath, (error) => {
      if (!error || res.headersSent) resolve();
      else reject(error);
    });
  });
}

/** Keeps a user-supplied file name for display only: no path parts, no control characters. */
export function displayFileName(raw: unknown, extension: string): string {
  let name = '';
  if (typeof raw === 'string') {
    try {
      name = decodeURIComponent(raw);
    } catch {
      name = raw;
    }
  }
  name = name
    .replace(/[\\/]/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 150);
  return name || `file.${extension}`;
}
