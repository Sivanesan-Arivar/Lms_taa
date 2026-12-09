import { describe, expect, it } from 'vitest';
import type { StudyMaterial } from '../contracts';
import { bySubject } from '../pages/library/MaterialsPage';

const item = (id: string, subject: string): StudyMaterial => ({
  id,
  title: id,
  kind: 'NOTES',
  year: null,
  subject: { id: subject, name: subject },
  class: null,
  file: { name: `${id}.pdf`, mimeType: 'application/pdf', sizeBytes: 2048 },
  createdAt: '2026-12-09T10:00:00.000Z',
});

describe('study material grouping', () => {
  it('groups by subject and keeps the order the API sent', () => {
    const groups = bySubject([item('a', 'Biology'), item('b', 'Biology'), item('c', 'Physics')]);
    expect(groups.map((group) => [group.subject, group.items.map((entry) => entry.id)])).toEqual([
      ['Biology', ['a', 'b']],
      ['Physics', ['c']],
    ]);
  });

  it('gives no groups for no items', () => {
    expect(bySubject([])).toEqual([]);
  });
});
