import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createDatabase } from './lib/database.js';
import { createLogger } from './lib/logger.js';
import { createMailer } from './lib/mailer.js';

const env = loadEnv();
const logger = createLogger(env);
const database = createDatabase(logger, env.DATABASE_URL);

const app = createApp({
  env,
  logger,
  checkDatabase: database.check,
  prisma: database.prisma,
  mailer: createMailer(env, logger),
});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API listening');
});

// Sessions and reset links that can no longer be used are removed once an hour, so the tables
// hold only what is live. An expired session is refused on use whether or not this has run.
const HOUR_MS = 3_600_000;
async function purgeExpired(): Promise<void> {
  const now = new Date();
  const [sessions, tokens] = await Promise.all([
    database.prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    database.prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  if (sessions.count + tokens.count > 0) {
    logger.info({ sessions: sessions.count, resetTokens: tokens.count }, 'Removed expired sessions and reset links');
  }
}
const housekeeping = setInterval(() => {
  purgeExpired().catch((error: unknown) => logger.warn({ err: error }, 'Housekeeping failed'));
}, HOUR_MS);
housekeeping.unref();

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close((closeError) => {
    database
      .disconnect()
      .catch((error: unknown) => logger.error({ err: error }, 'Database disconnect failed'))
      .finally(() => {
        if (closeError) logger.error({ err: closeError }, 'HTTP server close failed');
        process.exit(closeError ? 1 : 0);
      });
  });
  // Do not hang forever on open connections.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
