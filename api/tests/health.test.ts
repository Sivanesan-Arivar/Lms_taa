import { apiErrorSchema, healthResponseSchema, readinessResponseSchema } from '../src/contracts/index.js';
import type { PrismaClient } from '@prisma/client';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

const ALLOWED_ORIGIN = 'http://localhost:5174';

function buildApp(databaseUp = true) {
  const env = loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://unused',
    CORS_ORIGINS: `http://localhost:5173,${ALLOWED_ORIGIN}`,
  });
  return createApp({
    env,
    logger: pino({ level: 'silent' }),
    checkDatabase: async () => databaseUp,
    // These tests send no session cookie, so the database client is never touched.
    prisma: null as unknown as PrismaClient,
    mailer: { send: async () => {} },
  });
}

describe('GET /api/v1/health', () => {
  it('returns the liveness payload in the shared schema', async () => {
    const response = await request(buildApp()).get('/api/v1/health');

    expect(response.status).toBe(200);
    const body = healthResponseSchema.parse(response.body);
    expect(body.data.service).toBe('api');
  });

  it('attaches a request id to every response', async () => {
    const response = await request(buildApp()).get('/api/v1/health');
    expect(response.headers['x-request-id']).toMatch(/^[\w-]{8,64}$/);
  });
});

describe('GET /api/v1/ready', () => {
  it('returns 200 when the database is reachable', async () => {
    const response = await request(buildApp(true)).get('/api/v1/ready');

    expect(response.status).toBe(200);
    expect(readinessResponseSchema.parse(response.body).data).toEqual({
      status: 'ready',
      checks: { database: 'up' },
    });
  });

  it('returns 503 when the database is unreachable', async () => {
    const response = await request(buildApp(false)).get('/api/v1/ready');

    expect(response.status).toBe(503);
    expect(readinessResponseSchema.parse(response.body).data).toEqual({
      status: 'degraded',
      checks: { database: 'down' },
    });
  });
});

describe('error handling', () => {
  it('returns the error envelope for unknown routes', async () => {
    const response = await request(buildApp()).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(apiErrorSchema.parse(response.body).error.code).toBe('NOT_FOUND');
  });

  it('returns the error envelope for malformed JSON', async () => {
    const response = await request(buildApp())
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{not json');

    expect(response.status).toBe(400);
    expect(apiErrorSchema.parse(response.body).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('CORS', () => {
  it('allows a configured portal origin with credentials', async () => {
    const response = await request(buildApp())
      .get('/api/v1/health')
      .set('Origin', ALLOWED_ORIGIN);

    expect(response.headers['access-control-allow-origin']).toBe(ALLOWED_ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not allow an origin that is not on the list', async () => {
    const response = await request(buildApp())
      .get('/api/v1/health')
      .set('Origin', 'http://evil.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('configuration', () => {
  it('refuses to start without a database URL', () => {
    expect(() => loadEnv({ NODE_ENV: 'test' })).toThrow(/DATABASE_URL/);
  });
});
