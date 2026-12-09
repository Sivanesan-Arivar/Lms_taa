// A guardian's own children and a student's own classes.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Child, MyClass } from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { tenantTools } from '../shared/access.js';
import { toPerson } from '../shared/format.js';

export function ownRecordRoutes({ prisma }: { prisma: PrismaClient }): Router {
  const router = Router();
  const { scope } = tenantTools(prisma);

  // A guardian sees only the students linked to their own membership.
  router.get('/guardian/children', async (req, res) => {
    const auth = requireRole(req, 'GUARDIAN');
    const links = await scope(auth).guardianLink.findMany({
      where: { guardianMembershipId: auth.membership.id },
      include: {
        student: { include: { user: true, classes: { include: { classGroup: true } } } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const data: Child[] = links.map((link) => ({
      ...toPerson(link.student),
      relationship: link.relationship,
      classes: link.student.classes.map((entry) => entry.classGroup.name),
    }));
    res.json({ data });
  });

  // A student sees only the classes they are in.
  router.get('/student/classes', async (req, res) => {
    const auth = requireRole(req, 'STUDENT');
    const rows = await scope(auth).classStudent.findMany({
      where: { studentMembershipId: auth.membership.id },
      include: { classGroup: { include: { academicYear: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const data: MyClass[] = rows.map((row) => ({
      id: row.classGroup.id,
      name: row.classGroup.name,
      academicYearName: row.classGroup.academicYear.name,
    }));
    res.json({ data });
  });

  return router;
}
