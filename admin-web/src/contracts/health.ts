import { z } from 'zod';
import { dataEnvelope } from './envelope.js';

/** GET /api/v1/health — the process is running. */
export const healthSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  version: z.string(),
  uptimeSeconds: z.number(),
  timestamp: z.string(),
});
export type Health = z.infer<typeof healthSchema>;
export const healthResponseSchema = dataEnvelope(healthSchema);

/** GET /api/v1/ready — the process can reach what it depends on. */
export const readinessSchema = z.object({
  status: z.enum(['ready', 'degraded']),
  checks: z.object({
    database: z.enum(['up', 'down']),
  }),
});
export type Readiness = z.infer<typeof readinessSchema>;
export const readinessResponseSchema = dataEnvelope(readinessSchema);
