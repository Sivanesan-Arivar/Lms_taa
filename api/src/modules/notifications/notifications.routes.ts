// Notifications and the student directory. Staff find students with their guardians and send
// a message to classes or chosen students, their guardians or both; students and guardians
// read theirs in an inbox.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Logger } from '../../lib/logger.js';
import type { Mailer } from '../../lib/mailer.js';
import {
  directoryQuerySchema,
  notificationSendSchema,
  paginationQuerySchema,
} from '../../contracts/index.js';
import { requireRole } from '../../middleware/auth.js';
import { STAFF, idParam, tenantTools } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { classesReached, studentsReached } from '../shared/reach.js';
import {
  directoryInclude,
  directoryWhere,
  emailCopies,
  resolveAudience,
  toDirectoryStudent,
} from './notifications.service.js';

interface Deps {
  prisma: PrismaClient;
  mailer: Mailer;
  logger: Logger;
}

/** Most entries an inbox returns at once, newest first. */
const INBOX_LIMIT = 100;

export function notificationsRouter({ prisma, mailer, logger }: Deps): Router {
  const router = Router();
  const { scope, audit } = tenantTools(prisma);

  // ------------------------------------------------------------------ directory

  router.get('/students/directory', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    // A teacher finds only students of their own classes.
    const where = { AND: [directoryWhere(directoryQuerySchema.parse(req.query)), studentsReached(auth)] };
    const [rows, total] = await Promise.all([
      db.academyMembership.findMany({
        where,
        include: directoryInclude,
        orderBy: [{ user: { fullName: 'asc' } }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.academyMembership.count({ where }),
    ]);
    res.json({ data: rows.map(toDirectoryStudent), meta: { page, pageSize, total } });
  });

  // ------------------------------------------------------------------ sending

  router.post('/notifications', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const input = notificationSendSchema.parse(req.body);
    const db = scope(auth);
    const { students, recipients, withoutGuardian } = await resolveAudience(db, input, {
      classes: classesReached(auth),
      students: studentsReached(auth),
    });
    if (recipients.length === 0) throw notFound('Anyone to notify in this selection');

    const notification = await prisma.$transaction(async (tx) => {
      const created = await tx.notification.create({
        data: { academyId: auth.membership.academyId, senderMembershipId: auth.membership.id, title: input.title, body: input.body },
      });
      await tx.notificationRecipient.createMany({
        data: recipients.map((recipient) => ({
          academyId: auth.membership.academyId,
          notificationId: created.id,
          membershipId: recipient.membershipId,
          studentMembershipId: recipient.studentMembershipId,
        })),
      });
      return created;
    });
    const guardians = recipients.filter((recipient) => recipient.kind === 'GUARDIAN').length;
    await audit(req, auth, 'notification.sent', 'Notification', notification.id, {
      students: input.toStudents ? students.length : 0,
      guardians,
    });

    if (input.alsoEmail) {
      const academy = await prisma.academy.findUniqueOrThrow({ where: { id: auth.membership.academyId } });
      // Not awaited: the answer should not wait for the mail server.
      void emailCopies(mailer, logger, recipients, {
        title: input.title,
        body: input.body,
        academyName: academy.name,
        sender: auth.user.fullName,
      });
    }

    res.status(201).json({
      data: { id: notification.id, students: input.toStudents ? students.length : 0, guardians, withoutGuardian },
    });
  });

  /** Sent notifications with how many have read them. Teachers see their own; administrators all. */
  router.get('/notifications', async (req, res) => {
    const auth = requireRole(req, ...STAFF);
    const db = scope(auth);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const where = auth.membership.role === 'TEACHER' ? { senderMembershipId: auth.membership.id } : {};
    const [rows, total] = await Promise.all([
      db.notification.findMany({
        where,
        include: { sender: { include: { user: true } }, _count: { select: { recipients: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.notification.count({ where }),
    ]);
    const reads = await db.notificationRecipient.groupBy({
      by: ['notificationId'],
      where: { notificationId: { in: rows.map((row) => row.id) }, readAt: { not: null } },
      _count: { _all: true },
    });
    const readBy = new Map(reads.map((entry) => [entry.notificationId, entry._count._all]));
    res.json({
      data: rows.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        sentBy: row.sender.user.fullName,
        createdAt: row.createdAt.toISOString(),
        recipients: row._count.recipients,
        read: readBy.get(row.id) ?? 0,
      })),
      meta: { page, pageSize, total },
    });
  });

  // ------------------------------------------------------------------ inbox (students and guardians)

  router.get('/my/notifications', async (req, res) => {
    const auth = requireRole(req, 'STUDENT', 'GUARDIAN');
    const db = scope(auth);
    const me = auth.membership.id;
    const [rows, unread] = await Promise.all([
      db.notificationRecipient.findMany({
        where: { membershipId: me },
        include: { notification: { include: { sender: { include: { user: true } } } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: INBOX_LIMIT,
      }),
      db.notificationRecipient.count({ where: { membershipId: me, readAt: null } }),
    ]);
    // A guardian's copy says which child it is about.
    const childIds = [...new Set(rows.filter((row) => row.studentMembershipId !== me).map((row) => row.studentMembershipId))];
    const children = childIds.length
      ? await db.academyMembership.findMany({ where: { id: { in: childIds } }, include: { user: true } })
      : [];
    const childName = new Map(children.map((child) => [child.id, child.user.fullName]));
    res.json({
      data: {
        unread,
        items: rows.map((row) => ({
          id: row.id,
          title: row.notification.title,
          body: row.notification.body,
          sentBy: row.notification.sender.user.fullName,
          createdAt: row.notification.createdAt.toISOString(),
          readAt: row.readAt ? row.readAt.toISOString() : null,
          about:
            row.studentMembershipId === me
              ? null
              : { membershipId: row.studentMembershipId, fullName: childName.get(row.studentMembershipId) ?? 'Your child' },
        })),
      },
    });
  });

  router.post('/my/notifications/:id/read', async (req, res) => {
    const auth = requireRole(req, 'STUDENT', 'GUARDIAN');
    const { id } = idParam.parse(req.params);
    const db = scope(auth);
    const entry = await db.notificationRecipient.findFirst({ where: { id, membershipId: auth.membership.id } });
    if (!entry) throw notFound('Notification');
    if (!entry.readAt) await db.notificationRecipient.updateMany({ where: { id }, data: { readAt: new Date() } });
    res.status(204).end();
  });

  router.post('/my/notifications/read-all', async (req, res) => {
    const auth = requireRole(req, 'STUDENT', 'GUARDIAN');
    await scope(auth).notificationRecipient.updateMany({
      where: { membershipId: auth.membership.id, readAt: null },
      data: { readAt: new Date() },
    });
    res.status(204).end();
  });

  return router;
}
