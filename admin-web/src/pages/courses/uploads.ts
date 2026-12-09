// What a lesson file upload accepts, and the small helpers around it.
import { z } from 'zod';
import { UPLOAD_TYPES } from '../../contracts';

export const ACCEPTED_TYPES = Object.keys(UPLOAD_TYPES).join(',');
export const ACCEPTED_HINT = 'Video (MP4 or WebM), PDF, images, audio (MP3), Word, PowerPoint, Excel or text.';

/** The answer to "create a lesson": only its id is needed, to attach the file to it. */
export const createdLessonSchema = z.object({ data: z.object({ id: z.string() }) });
