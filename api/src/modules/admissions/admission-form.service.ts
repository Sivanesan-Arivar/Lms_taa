// The academy's admission form settings: loading them (with defaults), and checking an
// application's programme and answers against them.
import type { Prisma } from '@prisma/client';
import {
  DEFAULT_ADMISSION_FORM,
  admissionFormSettingsSchema,
  type AdmissionAnswer,
  type AdmissionFormSettings,
} from '../../contracts/index.js';
import { invalid } from '../shared/errors.js';

type FormReader = { admissionForm: { findFirst(args: { where: { academyId: string } }): Promise<{ settings: Prisma.JsonValue } | null> } };

/** The saved settings, or the defaults when none were saved (or a stored value no longer fits). */
export async function loadFormSettings(db: FormReader, academyId: string): Promise<AdmissionFormSettings> {
  const row = await db.admissionForm.findFirst({ where: { academyId } });
  const parsed = admissionFormSettingsSchema.safeParse(row?.settings);
  return parsed.success ? parsed.data : DEFAULT_ADMISSION_FORM;
}

/**
 * The programme must be one of the academy's choices when it listed any. Answers are matched
 * to the questions by key: required ones must be filled, list answers must be a listed
 * choice, dates and numbers must look right. Unknown keys are ignored.
 */
export function checkApplication(
  settings: AdmissionFormSettings,
  input: { programme: string; answers: Record<string, string> },
): AdmissionAnswer[] {
  if (settings.programmes.length > 0 && !settings.programmes.includes(input.programme) && input.programme !== 'Not sure yet') {
    throw invalid('Choose one of the programmes listed');
  }
  const answers: AdmissionAnswer[] = [];
  for (const question of settings.questions) {
    const value = (input.answers[question.id] ?? '').trim();
    if (!value) {
      if (question.required) throw invalid(`Please answer: ${question.label}`);
      continue;
    }
    if (question.type === 'select' && !question.options.includes(value)) {
      throw invalid(`Choose one of the options for: ${question.label}`);
    }
    if (question.type === 'number' && !/^-?\d+(\.\d+)?$/.test(value)) {
      throw invalid(`Enter a number for: ${question.label}`);
    }
    if (question.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw invalid(`Enter a date for: ${question.label}`);
    }
    answers.push({ fieldId: question.id, label: question.label, value });
  }
  return answers;
}
