import type { PrismaClient, SiteImage as SiteImageRow } from '@prisma/client';
import { Router, type Request } from 'express';
import {
  SITE_IMAGE_MAX_MB,
  SITE_IMAGE_TYPES,
  defaultSiteContent,
  paginationQuerySchema,
  siteContentSchema,
  type SiteContent,
  type SiteImage,
} from '../../contracts/index.js';
import type { Env } from '../../config/env.js';
import { recordAudit } from '../../lib/audit.js';
import type { Logger } from '../../lib/logger.js';
import { sendStoredFile, type Storage } from '../../lib/storage.js';
import { requireSystemAdmin } from '../../middleware/auth.js';
import { idParam } from '../shared/access.js';
import { notFound } from '../shared/errors.js';
import { receiveUpload, type UploadRules } from '../shared/uploads.js';

/** The single row that holds the welcome website. */
const SITE_ID = 'welcome';

/** Website pictures live in their own storage folder, apart from every academy's files. */
const SITE_FOLDER = 'site';

const SITE_IMAGE_RULES: UploadRules = {
  types: SITE_IMAGE_TYPES,
  wrongType: 'Upload a picture: PNG, JPEG, WebP or GIF',
  noun: 'Pictures',
  empty: 'The picture is empty',
};

interface SiteDeps {
  prisma: PrismaClient;
  logger: Pick<Logger, 'warn'>;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

/** The address of a picture as the API is reached from outside (behind the proxy in production). */
const imageUrl = (req: Request, id: string) => `${req.protocol}://${req.get('host')}/api/v1/site/images/${id}`;

const toSiteImage = (req: Request, row: SiteImageRow): SiteImage => ({
  id: row.id,
  url: imageUrl(req, row.id),
  name: row.originalName,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes,
  createdAt: row.createdAt.toISOString(),
});

/**
 * The welcome website's content and design.
 *
 * Reading is public: it is exactly what the website shows to every visitor. Saving is for a
 * platform administrator only, checked here from the session, and goes through the same
 * origin and CSRF checks as every other change.
 */
export function siteRouter({ prisma, logger, storage, env }: SiteDeps): Router {
  const router = Router();

  async function current(): Promise<SiteContent> {
    const row = await prisma.siteContent.findUnique({ where: { id: SITE_ID } });
    if (!row) return defaultSiteContent;
    const parsed = siteContentSchema.safeParse(row.content);
    if (parsed.success) return parsed.data;
    // Saved under an older shape. The website keeps working on the defaults until it is saved again.
    logger.warn({ issues: parsed.error.issues.length }, 'Saved website content no longer matches the schema');
    return defaultSiteContent;
  }

  router.get('/site/content', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ data: await current() });
  });

  router.put('/site/content', async (req, res) => {
    const auth = requireSystemAdmin(req);
    const content = siteContentSchema.parse(req.body);
    await prisma.siteContent.upsert({
      where: { id: SITE_ID },
      create: { id: SITE_ID, content, updatedByUserId: auth.user.id },
      update: { content, updatedByUserId: auth.user.id },
    });
    await recordAudit(prisma, {
      academyId: null,
      actorUserId: auth.user.id,
      action: 'site.content_updated',
      entityType: 'SiteContent',
      entityId: SITE_ID,
      ip: req.ip,
    });
    res.json({ data: content });
  });

  // ---- Pictures for the website: uploaded by a platform administrator, public to read ----

  router.get('/site/images', async (req, res) => {
    requireSystemAdmin(req);
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [rows, total] = await Promise.all([
      prisma.siteImage.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
      prisma.siteImage.count(),
    ]);
    res.json({ data: rows.map((row) => toSiteImage(req, row)), meta: { page, pageSize, total } });
  });

  /** The body is the picture itself; its name travels in X-File-Name. */
  router.post('/site/images', async (req, res) => {
    const auth = requireSystemAdmin(req);
    const saved = await receiveUpload(storage, req, SITE_FOLDER, Math.min(env.MAX_UPLOAD_MB, SITE_IMAGE_MAX_MB), SITE_IMAGE_RULES);
    let row: SiteImageRow;
    try {
      row = await prisma.siteImage.create({ data: { ...saved, uploadedByUserId: auth.user.id } });
    } catch (error) {
      await storage.remove(SITE_FOLDER, saved.storedName);
      throw error;
    }
    await recordAudit(prisma, {
      academyId: null,
      actorUserId: auth.user.id,
      action: 'site.image_uploaded',
      entityType: 'SiteImage',
      entityId: row.id,
      ip: req.ip,
    });
    res.status(201).json({ data: toSiteImage(req, row) });
  });

  router.delete('/site/images/:id', async (req, res) => {
    const auth = requireSystemAdmin(req);
    const { id } = idParam.parse(req.params);
    const row = await prisma.siteImage.findUnique({ where: { id } });
    if (!row) throw notFound('Picture');
    await prisma.siteImage.delete({ where: { id } });
    await storage.remove(SITE_FOLDER, row.storedName);
    await recordAudit(prisma, {
      academyId: null,
      actorUserId: auth.user.id,
      action: 'site.image_deleted',
      entityType: 'SiteImage',
      entityId: id,
      ip: req.ip,
    });
    res.status(204).end();
  });

  /**
   * Public, like the website itself, and embeddable from any origin (link previews). A picture
   * never changes under its id, so it is cached for a long time.
   */
  router.get('/site/images/:id', async (req, res) => {
    const { id } = idParam.parse(req.params);
    const row = await prisma.siteImage.findUnique({ where: { id } });
    if (!row) throw notFound('Picture');
    try {
      await sendStoredFile(
        res,
        storage.resolve(SITE_FOLDER, row.storedName),
        { mimeType: row.mimeType, name: row.originalName },
        { isPublic: true },
      );
    } catch {
      throw notFound('Picture');
    }
  });

  return router;
}
