// Mounts the library routes: the study material library and the doubts asked on lessons.
import type { PrismaClient } from '@prisma/client';
import { Router } from 'express';
import type { Env } from '../../config/env.js';
import type { Storage } from '../../lib/storage.js';
import { doubtRoutes } from './doubts.routes.js';
import { materialRoutes } from './materials.routes.js';

interface Deps {
  prisma: PrismaClient;
  storage: Storage;
  env: Pick<Env, 'MAX_UPLOAD_MB'>;
}

export function libraryRouter({ prisma, storage, env }: Deps): Router {
  const router = Router();
  router.use(materialRoutes({ prisma, storage, env }));
  router.use(doubtRoutes({ prisma }));
  return router;
}
