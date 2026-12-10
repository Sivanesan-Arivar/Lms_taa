import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import type { Env } from './config/env.js';
import { ERROR_CODES } from './contracts/index.js';
import { openApiDocument } from './docs/openapi.js';
import { errorHandler, notFoundHandler } from './lib/error-handler.js';
import { AppError } from './lib/errors.js';
import { FAVICON_ICO } from './lib/favicon.js';
import type { Logger } from './lib/logger.js';
import type { Mailer } from './lib/mailer.js';
import { authenticate, csrfProtection } from './middleware/auth.js';
import { createStorage } from './lib/storage.js';
import { academicsRouter } from './modules/academics/academics.routes.js';
import { assessmentsRouter } from './modules/assessments/assessments.routes.js';
import { academiesRouter } from './modules/academies/academies.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { coursesRouter } from './modules/courses/courses.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { schoolLifeRouter } from './modules/schoollife/schoollife.routes.js';
import { siteRouter } from './modules/site/site.routes.js';
import { admissionsRouter } from './modules/admissions/admissions.routes.js';
import { markingRouter } from './modules/marking/marking.routes.js';
import { libraryRouter } from './modules/library/library.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { timetableRouter } from './modules/timetable/timetable.routes.js';
import { membersRouter } from './modules/members/members.routes.js';

export interface AppDeps {
  env: Env;
  logger: Logger;
  checkDatabase: () => Promise<boolean>;
  prisma: PrismaClient;
  mailer: Mailer;
}

const REQUEST_ID_PATTERN = /^[\w-]{8,64}$/;

/** Builds the Express application. Dependencies are passed in so tests can supply their own. */
export function createApp({ env, logger, checkDatabase, prisma, mailer }: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');
  // One reverse proxy sits in front of the API in production.
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const supplied = req.headers['x-request-id'];
        const id =
          typeof supplied === 'string' && REQUEST_ID_PATTERN.test(supplied)
            ? supplied
            : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
    }),
  );

  // Swagger UI needs inline scripts, so it gets a relaxed policy; everything else is strict.
  app.use(
    '/api/v1/docs',
    helmet({ contentSecurityPolicy: false }),
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument),
  );

  app.use(helmet());
  // Only the configured portal origins may call the API with credentials.
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const v1 = Router();
  // Health checks stay outside authentication so they work while the database is down.
  v1.use(healthRouter({ checkDatabase }));

  // Order matters: identify the caller, then reject forged state-changing requests,
  // then let each route apply its own role and tenant checks.
  v1.use(authenticate({ prisma, env }));
  // A ceiling on any one caller, so a runaway script or a scraper cannot crowd out a school.
  // Counted per session when signed in: a whole class often shares one network address.
  v1.use(
    rateLimit({
      windowMs: 60_000,
      limit: env.API_RATE_LIMIT_PER_MINUTE,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      keyGenerator: (req) => (req.auth ? `session:${req.auth.sessionId}` : `address:${ipKeyGenerator(req.ip ?? '')}`),
      handler: () => {
        throw new AppError(429, ERROR_CODES.RATE_LIMITED, 'Too many requests. Wait a moment and try again.');
      },
    }),
  );
  v1.use(csrfProtection(env));
  v1.use(authRouter({ prisma, env, logger, mailer }));
  v1.use(academiesRouter({ prisma }));
  v1.use(membersRouter({ prisma, mailer, logger, env }));
  v1.use(auditRouter({ prisma }));
  v1.use(academicsRouter({ prisma }));
  const storage = createStorage(env.UPLOAD_DIR);
  v1.use(coursesRouter({ prisma, env, storage }));
  v1.use(assessmentsRouter({ prisma, storage, env }));
  v1.use(schoolLifeRouter({ prisma, env, storage }));
  v1.use(reportsRouter({ prisma }));
  v1.use(siteRouter({ prisma, logger, storage, env }));
  v1.use(admissionsRouter({ prisma, env, logger }));
  v1.use(markingRouter({ prisma }));
  v1.use(timetableRouter({ prisma }));
  v1.use(libraryRouter({ prisma, env, storage }));
  v1.use(notificationsRouter({ prisma, mailer, logger }));
  app.use('/api/v1', v1);

  // Files opened straight from the API show the academy icon, not a stale or missing one.
  app.get('/favicon.ico', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=604800').type('image/x-icon').send(FAVICON_ICO);
  });

  app.use(notFoundHandler);
  app.use(errorHandler(logger));

  return app;
}
