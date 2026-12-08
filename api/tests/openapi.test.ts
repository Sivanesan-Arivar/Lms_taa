import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { openApiDocument, operations } from '../src/docs/openapi.js';

const modules = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'modules');

/** Every `router.<method>('<path>'` in the route files, as "method path". */
function declaredRoutes(): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(modules, { recursive: true, encoding: 'utf8' })) {
    if (!entry.endsWith('.routes.ts')) continue;
    const source = readFileSync(path.join(modules, entry), 'utf8');
    for (const match of source.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
      found.push(`${match[1]} ${match[2]}`);
    }
  }
  return found.sort();
}

describe('OpenAPI description', () => {
  it('lists exactly the routes the API declares', () => {
    const described = operations.map((operation) => `${operation.method} ${operation.path}`).sort();
    expect(described).toEqual(declaredRoutes());
    expect(new Set(described).size).toBe(described.length);
  });

  it('describes request and response shapes from the contracts', () => {
    const paths = openApiDocument.paths as Record<string, Record<string, any>>;
    const login = paths['/auth/login']!.post;
    expect(login.requestBody.content['application/json'].schema.required).toEqual(['email', 'password']);
    expect(login.security).toBeUndefined();

    const overview = paths['/guardian/children/{id}/overview']!.get;
    expect(overview.security).toEqual([{ sessionCookie: [] }]);
    expect(overview.description).toContain('guardians only');
    expect(overview.parameters).toEqual([{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }]);
    expect(Object.keys(overview.responses)).toEqual(expect.arrayContaining(['200', '401', '403', '404']));
    const data = overview.responses['200'].content['application/json'].schema.properties.data;
    expect(Object.keys(data.properties)).toEqual(
      expect.arrayContaining(['student', 'attendance', 'assignments', 'results', 'upcoming']),
    );

    expect(paths['/classes/{id}/attendance']!.get.parameters.map((p: { name: string }) => p.name)).toEqual(['id', 'date']);
  });
});
