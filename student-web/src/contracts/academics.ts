import { z } from 'zod';
import { dataEnvelope, listEnvelope } from './envelope.js';

const nameSchema = z.string().trim().min(1).max(120);
/** Calendar date, YYYY-MM-DD. */
const dateSchema = z.iso.date();

const person = z.object({ membershipId: z.string(), fullName: z.string(), email: z.string() });
export type Person = z.infer<typeof person>;

// ---- Academic years ----
export const academicYearInputSchema = z.object({
  name: nameSchema,
  startsOn: dateSchema,
  endsOn: dateSchema,
});
export const academicYearSchema = z.object({
  id: z.string(),
  name: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
});
export type AcademicYear = z.infer<typeof academicYearSchema>;
export const academicYearResponseSchema = dataEnvelope(academicYearSchema);
export const academicYearListResponseSchema = listEnvelope(academicYearSchema);

// ---- Terms ----
export const termInputSchema = z.object({
  academicYearId: z.uuid(),
  name: nameSchema,
  startsOn: dateSchema,
  endsOn: dateSchema,
});
export const termSchema = z.object({
  id: z.string(),
  academicYearId: z.string(),
  academicYearName: z.string(),
  name: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
});
export type Term = z.infer<typeof termSchema>;
export const termResponseSchema = dataEnvelope(termSchema);
export const termListResponseSchema = listEnvelope(termSchema);

// ---- Subjects ----
export const subjectInputSchema = z.object({
  name: nameSchema,
  code: z.string().trim().max(20).optional(),
});
export const subjectSchema = z.object({ id: z.string(), name: z.string(), code: z.string().nullable() });
export type Subject = z.infer<typeof subjectSchema>;
export const subjectResponseSchema = dataEnvelope(subjectSchema);
export const subjectListResponseSchema = listEnvelope(subjectSchema);

// ---- Classes ----
export const classInputSchema = z.object({ academicYearId: z.uuid(), name: nameSchema });
export const classSchema = z.object({
  id: z.string(),
  academicYearId: z.string(),
  academicYearName: z.string(),
  name: z.string(),
  studentCount: z.number().int(),
  /** Teachers the academy administrator assigned to the class. */
  teachers: z.array(z.object({ membershipId: z.string(), fullName: z.string() })),
});
export type ClassGroup = z.infer<typeof classSchema>;
export const classResponseSchema = dataEnvelope(classSchema);
export const classListResponseSchema = listEnvelope(classSchema);
/** `mine=true`: only the classes the signed-in teacher is assigned to. */
export const classListQuerySchema = z.object({ mine: z.enum(['true', 'false']).optional() });

export const addClassStudentRequestSchema = z.object({ membershipId: z.uuid() });
export const classStudentListResponseSchema = listEnvelope(person);
export const addClassTeacherRequestSchema = z.object({ membershipId: z.uuid() });
export const classTeacherListResponseSchema = listEnvelope(person);

// ---- Guardian links ----
export const createGuardianLinkRequestSchema = z.object({
  guardianMembershipId: z.uuid(),
  studentMembershipId: z.uuid(),
  relationship: z.string().trim().min(1).max(60),
});
export const guardianLinkSchema = z.object({
  id: z.string(),
  guardian: person,
  student: person,
  relationship: z.string(),
});
export type GuardianLink = z.infer<typeof guardianLinkSchema>;
export const guardianLinkResponseSchema = dataEnvelope(guardianLinkSchema);
export const guardianLinkListResponseSchema = listEnvelope(guardianLinkSchema);

// ---- What a guardian or a student sees about themselves ----
export const childSchema = person.extend({ relationship: z.string(), classes: z.array(z.string()) });
export type Child = z.infer<typeof childSchema>;
export const childListResponseSchema = dataEnvelope(z.array(childSchema));

export const myClassSchema = z.object({ id: z.string(), name: z.string(), academicYearName: z.string() });
export type MyClass = z.infer<typeof myClassSchema>;
export const myClassListResponseSchema = dataEnvelope(z.array(myClassSchema));

// ---- Academies (system administrator) ----
export const updateAcademyRequestSchema = z
  .object({
    name: nameSchema.optional(),
    status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  })
  .refine((value) => value.name !== undefined || value.status !== undefined, 'Nothing to change');
