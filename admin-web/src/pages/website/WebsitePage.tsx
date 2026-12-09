// The website editor page: load, edit tab by tab, check and publish the public website content.
import { ExternalLink, RotateCcw, Save } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import { showToast } from '../../components/Toaster';
import { defaultSiteContent, siteContentSchema, type SiteContent } from '../../contracts';
import { useSession } from '../../session/SessionProvider';
import { useSaveSiteContent, useSiteContent } from './hooks';
import { problemsIn, same, type Problem } from './problems';
import { smallButton } from './styles';
import { TabBody } from './TabBody';
import { tabs, type Change, type TabId } from './tabs';

/** Where the public website lives, for the "View website" link. */
const websiteUrl = (import.meta.env.VITE_WELCOME_URL ?? 'http://localhost:5170').replace(/\/+$/, '');

/**
 * The editor for the public welcome website: every text, list, link and colour on it.
 * Saving replaces the published content at once. The API accepts it from a platform
 * administrator only and checks every value again.
 */
export function WebsitePage() {
  const session = useSession();
  const [tab, setTab] = useState<TabId>('design');
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const messages = useRef<HTMLDivElement>(null);

  const saved = useSiteContent(session.user.isSystemAdmin);

  // The form starts from what is published.
  useEffect(() => {
    if (saved.data) setDraft((current) => current ?? saved.data);
  }, [saved.data]);

  const dirty = draft !== null && saved.data !== undefined && !same(draft, saved.data);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const save = useSaveSiteContent(setDraft);

  // A problem found on saving is shown at the top of the page; bring it into view, since the
  // save bar may have been pressed from far down a long form.
  const failed = problems.length > 0 || save.isError;
  useEffect(() => {
    if (failed) messages.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [failed, problems]);

  if (!session.user.isSystemAdmin) {
    return (
      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="text-base font-semibold text-ink">Website</h2>
        <p className="mt-1 text-sm text-muted">Only a platform administrator can edit the public website.</p>
      </section>
    );
  }
  if (saved.isError) {
    return (
      <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
        The website content could not be loaded. Check your connection and reload the page.
      </p>
    );
  }
  if (!draft) return <p className="text-sm text-muted">Loading the website content…</p>;

  const change: Change = (key, patch) =>
    setDraft((current) => (current ? { ...current, [key]: { ...current[key], ...patch } } : current));

  const onSave = () => {
    const found = problemsIn(draft);
    setProblems(found);
    if (found.length > 0) {
      if (found[0]) setTab(found[0].tab);
      return;
    }
    save.mutate(siteContentSchema.parse(draft));
  };

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Website</h2>
          <p className="mt-1 text-sm text-muted">
            Everything on the public welcome website and its login page. Changes go live when you save.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={websiteUrl} target="_blank" rel="noreferrer" className={smallButton}>
            <ExternalLink size={14} aria-hidden="true" /> View website
          </a>
          <button
            type="button"
            className={smallButton}
            onClick={() => {
              setDraft(structuredClone(defaultSiteContent));
              setProblems([]);
              showToast('Original content loaded. Save to publish it.');
            }}
          >
            <RotateCcw size={14} aria-hidden="true" /> Load original content
          </button>
          <button
            type="button"
            className={smallButton}
            disabled={!dirty || save.isPending}
            onClick={() => {
              setDraft(saved.data ?? draft);
              setProblems([]);
            }}
          >
            Discard changes
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || save.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-strong disabled:opacity-50"
          >
            <Save size={15} aria-hidden="true" /> {save.isPending ? 'Saving…' : 'Save and publish'}
          </button>
        </div>
      </section>

      <div ref={messages} className="scroll-mt-4 space-y-3 empty:hidden">
      {dirty && problems.length === 0 && !save.isError && (
        <p role="status" className="rounded-lg bg-primary-soft px-4 py-2.5 text-sm text-primary-strong">
          You have changes that are not published yet.
        </p>
      )}
      {problems.length > 0 && (
        <div role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          <p className="font-semibold">Nothing was saved. Please correct:</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((problem) => (
              <li key={problem.text}>{problem.text}</li>
            ))}
          </ul>
        </div>
      )}
      {save.isError && (
        <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">
          {save.error instanceof ApiError && save.error.status === 403
            ? 'Only a platform administrator can change the website.'
            : save.error instanceof ApiError
              ? save.error.message
              : 'The website could not be saved. Try again.'}
        </p>
      )}
      </div>

      <div role="tablist" aria-label="Parts of the website" className="flex flex-wrap gap-2">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            onClick={() => setTab(entry.id)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${
              tab === entry.id
                ? 'border-primary bg-primary text-white'
                : 'border-line bg-white text-ink hover:bg-primary-soft'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="space-y-5">
        <TabBody
          tab={tab}
          draft={draft}
          change={change}
          setSections={(sections) => setDraft((current) => (current ? { ...current, sections } : current))}
        />
      </div>

      {/* Stays at the bottom of the screen while there is something to publish, however far down the form is. */}
      {dirty && (
        <div className="sticky bottom-0 z-10 -mx-3 border-t border-line bg-white/95 px-3 py-3 shadow-[0_-8px_20px_-12px_rgb(20_22_31/0.3)] backdrop-blur sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-ink">Changes not published yet</p>
            <div className="flex gap-2">
              <button
                type="button"
                className={smallButton}
                disabled={save.isPending}
                onClick={() => {
                  setDraft(saved.data ?? draft);
                  setProblems([]);
                }}
              >
                Discard
              </button>
              <button
                type="button"
                onClick={onSave}
                disabled={save.isPending}
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-strong disabled:opacity-50"
              >
                <Save size={15} aria-hidden="true" /> {save.isPending ? 'Saving…' : 'Save and publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
