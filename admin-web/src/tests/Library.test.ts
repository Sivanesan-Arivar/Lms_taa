import { describe, expect, it } from 'vitest';
import { materialsListPath } from '../pages/library/MaterialsPage';
import { uploadPath } from '../pages/library/UploadMaterialDialog';

const subjectId = '11111111-1111-4111-8111-111111111111';
const classId = '22222222-2222-4222-8222-222222222222';

describe('study material requests', () => {
  it('puts the upload details in the query string, leaving out empty ones', () => {
    const path = uploadPath({ subjectId, classId: '', kind: 'NOTES', title: '  Kinematics notes ', year: '' });
    const query = new URLSearchParams(path.split('?')[1]);
    expect(path.startsWith('/materials?')).toBe(true);
    expect(Object.fromEntries(query)).toEqual({ subjectId, kind: 'NOTES', title: 'Kinematics notes' });
  });

  it('sends the class and exam year when given, and encodes the title', () => {
    const path = uploadPath({ subjectId, classId, kind: 'PREVIOUS_YEAR_PAPER', title: 'NEET 2024 & answers', year: '2024' });
    const query = new URLSearchParams(path.split('?')[1]);
    expect(query.get('classId')).toBe(classId);
    expect(query.get('year')).toBe('2024');
    expect(query.get('title')).toBe('NEET 2024 & answers');
  });

  it('builds the list path from the filters', () => {
    expect(materialsListPath('', '')).toBe('/materials');
    expect(materialsListPath(subjectId, '')).toBe(`/materials?subjectId=${subjectId}`);
    expect(materialsListPath(subjectId, 'NOTES')).toBe(`/materials?subjectId=${subjectId}&kind=NOTES`);
  });
});
