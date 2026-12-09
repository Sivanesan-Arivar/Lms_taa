// Checks a website draft before saving and compares drafts for unsaved changes.
import { siteContentSchema, type SiteContent } from '../../contracts';
import { tabOf, tabs, type TabId } from './tabs';

export interface Problem {
  tab: TabId;
  text: string;
}

/** What is wrong with the draft, in words, with the tab to fix it on. */
export function problemsIn(draft: SiteContent): Problem[] {
  const parsed = siteContentSchema.safeParse(draft);
  if (parsed.success) return [];
  return parsed.error.issues.slice(0, 8).map((issue) => {
    const [first, ...rest] = issue.path;
    const tab = tabOf[first as keyof SiteContent] ?? 'design';
    const label = tabs.find((entry) => entry.id === tab)?.label ?? 'Design';
    const where = rest.map((part) => (typeof part === 'number' ? `entry ${part + 1}` : String(part))).join(', ');
    const what = issue.code === 'too_small' ? 'is empty' : issue.code === 'too_big' ? 'is too long' : issue.message;
    return { tab, text: `${label}${where ? ` (${where})` : ''}: ${what}` };
  });
}

export const same = (a: SiteContent, b: SiteContent) => JSON.stringify(a) === JSON.stringify(b);
