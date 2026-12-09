// Upload rules for homework pictures, on assignments and in hand-ins.
import type { UploadRules } from '../shared/uploads.js';

/** Image types a homework picture may have. */
const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

export const IMAGE_RULES: UploadRules = {
  types: IMAGE_TYPES,
  wrongType: 'Only images can be added here: a photo or a picture (JPG, PNG, WebP or GIF)',
  noun: 'Images',
  empty: 'The image is empty',
};
