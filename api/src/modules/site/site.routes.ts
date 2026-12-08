import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import { defaultSiteContent, siteContentSchema, type SiteContent } from '../../contracts/index.js';
import { recordAudit } from '../../lib/audit.js';
import type { Logger } from '../../lib/logger.js';
import { requireSystemAdmin } from '../../middleware/auth.js';

/** The single row that holds the welcome website. */
const SITE_ID = 'welcome';

interface SiteDeps {
  prisma: PrismaClient;
  logger: Pick<Logger, 'warn'>;
}

/**
 * The welcome website's content and design.
 *
 * Reading is public: it is exactly what the website shows to every visitor. Saving is for a
 * platform administrator only, checked here from the session, and goes through the same
 * origin and CSRF checks as every other change.
 */
export function siteRouter({ prisma, logger }: SiteDeps): Router {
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

  return router;
}
