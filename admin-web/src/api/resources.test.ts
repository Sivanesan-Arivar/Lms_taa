import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { listEverything } from './resources';

afterEach(() => vi.unstubAllGlobals());

describe('exporting a long list', () => {
  it('fetches every page, not just the first hundred rows', async () => {
    const total = 230;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const page = Number(new URL(String(input)).searchParams.get('page'));
      const data = Array.from({ length: Math.max(0, Math.min(100, total - (page - 1) * 100)) }, (_, index) => ({ id: `r${(page - 1) * 100 + index}` }));
      return new Response(JSON.stringify({ data, meta: { page, pageSize: 100, total } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const rows = await listEverything('/members', z.object({ id: z.string() }));
    expect(rows).toHaveLength(230);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
