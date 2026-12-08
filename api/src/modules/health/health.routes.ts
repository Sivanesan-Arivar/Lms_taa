import { Router } from 'express';
import type { Health, Readiness } from '../../contracts/index.js';
import { API_VERSION } from '../../config/env.js';

export interface HealthDeps {
  checkDatabase: () => Promise<boolean>;
}

export function healthRouter({ checkDatabase }: HealthDeps): Router {
  const router = Router();

  // Liveness: answers as long as the process is running. Used by the container health check.
  router.get('/health', (_req, res) => {
    const data: Health = {
      status: 'ok',
      service: 'api',
      version: API_VERSION,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
    res.json({ data });
  });

  // Readiness: 503 while a dependency is unreachable, so a proxy can stop sending traffic.
  router.get('/ready', async (_req, res) => {
    const databaseUp = await checkDatabase();
    const data: Readiness = {
      status: databaseUp ? 'ready' : 'degraded',
      checks: { database: databaseUp ? 'up' : 'down' },
    };
    res.status(databaseUp ? 200 : 503).json({ data });
  });

  return router;
}
