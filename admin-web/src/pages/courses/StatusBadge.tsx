// Draft / Published label for a course.

export function StatusBadge({ status }: { status: 'DRAFT' | 'PUBLISHED' }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-medium ${
        status === 'PUBLISHED' ? 'bg-success-soft text-success' : 'bg-canvas text-muted'
      }`}
    >
      {status === 'PUBLISHED' ? 'Published' : 'Draft'}
    </span>
  );
}
