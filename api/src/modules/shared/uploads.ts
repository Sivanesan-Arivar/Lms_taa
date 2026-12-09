// Receives one uploaded file (the raw request body) into storage, enforcing type and size.
import type { Request } from 'express';
import { ERROR_CODES, FILE_NAME_HEADER, UPLOAD_TYPES } from '../../contracts/index.js';
import { AppError } from '../../lib/errors.js';
import { DRAIN_BYTES, FileTooLargeError, displayFileName, type Storage } from '../../lib/storage.js';
import { invalid } from './errors.js';

export interface UploadRules {
  /** Allowed MIME types and the extension each is stored with. */
  types: Record<string, string>;
  wrongType: string;
  /** Plural noun for the size message, e.g. "Files" or "Images". */
  noun: string;
  empty: string;
}

/** Documents and media attached to lessons and hand-ins. */
export const FILE_RULES: UploadRules = {
  types: UPLOAD_TYPES,
  wrongType: 'This type of file cannot be uploaded',
  noun: 'Files',
  empty: 'The file is empty',
};

export interface ReceivedUpload {
  storedName: string;
  sizeBytes: number;
  mimeType: string;
  originalName: string;
}

/**
 * The request body is the file itself. Content-Type must be an allowed type and the display
 * name travels URI-encoded in X-File-Name. The body is streamed to disk and cut off at the size
 * limit; nothing is buffered in memory. The caller must remove the stored file if it then fails
 * to record it.
 */
export async function receiveUpload(
  storage: Storage,
  req: Request,
  academyId: string,
  maxMb: number,
  rules: UploadRules,
): Promise<ReceivedUpload> {
  const maxBytes = maxMb * 1024 * 1024;
  const mimeType = (req.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  const extension = rules.types[mimeType];
  if (!extension) throw invalid(rules.wrongType);
  const tooLarge = () => new AppError(413, ERROR_CODES.VALIDATION, `${rules.noun} can be at most ${maxMb} MB`);
  // Far past the limit: refuse without reading the body at all.
  if (Number(req.headers['content-length'] ?? 0) > maxBytes + DRAIN_BYTES) throw tooLarge();

  let saved: { storedName: string; sizeBytes: number };
  try {
    saved = await storage.save(academyId, extension, req, maxBytes);
  } catch (error) {
    if (error instanceof FileTooLargeError) throw tooLarge();
    throw error;
  }
  if (saved.sizeBytes === 0) {
    await storage.remove(academyId, saved.storedName);
    throw invalid(rules.empty);
  }
  return {
    storedName: saved.storedName,
    sizeBytes: saved.sizeBytes,
    mimeType,
    originalName: displayFileName(req.headers[FILE_NAME_HEADER], extension),
  };
}
