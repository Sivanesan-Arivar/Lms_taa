import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ApiError, apiGet, apiSend } from '../api/client';
import { showToast } from '../components/Toaster';
import {
  SITE_CORNERS,
  SITE_FONTS,
  SITE_ICONS,
  defaultSiteContent,
  siteContentResponseSchema,
  siteContentSchema,
  type SiteContent,
  type SiteSectionKey,
} from '../contracts';
import { useSession } from '../session/SessionProvider';

/** Where the public website lives, for the "View website" link. */
const websiteUrl = (import.meta.env.VITE_WELCOME_URL ?? 'http://localhost:5170').replace(/\/+$/, '');

const inputClass = 'mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink';
const smallButton =
  'inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-primary-soft disabled:opacity-40';
const grid = 'grid gap-4 sm:grid-cols-2';

// ---------------------------------------------------------------------------
// Small form parts
// ---------------------------------------------------------------------------

function Text(props: { label: string; value: string; onChange: (value: string) => void; hint?: string; rows?: number }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      {props.rows ? (
        <textarea
          id={id}
          rows={props.rows}
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          className={inputClass}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={props.value}
          onChange={(event) => props.onChange(event.target.value)}
          className={inputClass}
        />
      )}
      {props.hint && <p className="mt-1 text-xs text-muted">{props.hint}</p>}
    </div>
  );
}

function Colour(props: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  const valid = /^#[0-9a-fA-F]{6}$/.test(props.value);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          type="color"
          aria-label={`${props.label}: pick a colour`}
          value={valid ? props.value : '#000000'}
          onChange={(event) => props.onChange(event.target.value)}
          className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-white p-0.5"
        />
        <input
          id={id}
          type="text"
          value={props.value}
          onChange={(event) => props.onChange(event.target.value.trim())}
          className="w-28 rounded-lg border border-line bg-white px-3 py-2 font-mono text-sm text-ink"
        />
        {!valid && <span className="text-xs text-danger">Use a colour such as #27348b</span>}
      </div>
    </div>
  );
}

function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 text-sm font-medium text-ink">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
        className="h-4 w-4 accent-primary"
      />
      {props.label}
    </label>
  );
}

function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {props.label}
      </label>
      <select
        id={id}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value as T)}
        className={inputClass}
      >
        {props.options.map((option) => (
          <option key={option} value={option}>
            {option.charAt(0).toUpperCase() + option.slice(1)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Panel(props: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="text-base font-semibold text-ink">{props.title}</h3>
      {props.description && <p className="mt-1 text-sm text-muted">{props.description}</p>}
      <div className="mt-4 space-y-4">{props.children}</div>
    </section>
  );
}

const move = <T,>(items: T[], from: number, to: number): T[] => {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
};

function RowButtons(props: { name: string; index: number; count: number; onMove: (to: number) => void; onRemove?: () => void }) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        className={smallButton}
        disabled={props.index === 0}
        onClick={() => props.onMove(props.index - 1)}
        aria-label={`Move ${props.name} up`}
      >
        <ArrowUp size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={smallButton}
        disabled={props.index === props.count - 1}
        onClick={() => props.onMove(props.index + 1)}
        aria-label={`Move ${props.name} down`}
      >
        <ArrowDown size={14} aria-hidden="true" />
      </button>
      {props.onRemove && (
        <button type="button" className={smallButton} onClick={props.onRemove} aria-label={`Remove ${props.name}`}>
          <Trash2 size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** A list of entries that can be added, removed and reordered. */
function Items<T>(props: {
  /** What one entry is called, for example "Course". */
  name: string;
  items: T[];
  max: number;
  blank: T;
  onChange: (items: T[]) => void;
  children: (item: T, change: (patch: Partial<T>) => void) => ReactNode;
}) {
  const { items, onChange, name } = props;
  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <p className="rounded-lg bg-canvas px-3 py-2.5 text-sm text-muted">
          Nothing here yet. This part of the website stays hidden until you add one.
        </p>
      )}
      {items.map((item, index) => (
        <div key={index} className="rounded-xl border border-line bg-canvas/50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {name} {index + 1}
            </p>
            <RowButtons
              name={`${name} ${index + 1}`}
              index={index}
              count={items.length}
              onMove={(to) => onChange(move(items, index, to))}
              onRemove={() => onChange(items.filter((_, position) => position !== index))}
            />
          </div>
          <div className="mt-3 space-y-3">
            {props.children(item, (patch) =>
              onChange(items.map((entry, position) => (position === index ? { ...entry, ...patch } : entry))),
            )}
          </div>
        </div>
      ))}
      <button
        type="button"
        className={smallButton}
        disabled={items.length >= props.max}
        onClick={() => onChange([...items, props.blank])}
      >
        <Plus size={14} aria-hidden="true" /> Add {name.toLowerCase()}
      </button>
    </div>
  );
}

/** A list of single lines: phone numbers, address lines, short points. */
function Lines(props: { label: string; name: string; values: string[]; max: number; onChange: (values: string[]) => void }) {
  const { values, onChange } = props;
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">{props.label}</legend>
      <div className="mt-1.5 space-y-2">
        {values.map((value, index) => (
          <div key={index} className="flex items-center gap-2">
            <input
              type="text"
              aria-label={`${props.name} ${index + 1}`}
              value={value}
              onChange={(event) => onChange(values.map((entry, position) => (position === index ? event.target.value : entry)))}
              className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
            />
            <RowButtons
              name={`${props.name} ${index + 1}`}
              index={index}
              count={values.length}
              onMove={(to) => onChange(move(values, index, to))}
              onRemove={() => onChange(values.filter((_, position) => position !== index))}
            />
          </div>
        ))}
        <button type="button" className={smallButton} disabled={values.length >= props.max} onClick={() => onChange([...values, ''])}>
          <Plus size={14} aria-hidden="true" /> Add {props.name.toLowerCase()}
        </button>
      </div>
    </fieldset>
  );
}

interface HeadingValue {
  eyebrow: string;
  title: string;
  subtitle: string;
}

function HeadingFields(props: { value: HeadingValue; onChange: (patch: Partial<HeadingValue>) => void }) {
  return (
    <>
      <div className={grid}>
        <Text label="Small label above the title" value={props.value.eyebrow} onChange={(eyebrow) => props.onChange({ eyebrow })} />
        <Text label="Title" value={props.value.title} onChange={(title) => props.onChange({ title })} />
      </div>
      <Text label="Text under the title" value={props.value.subtitle} onChange={(subtitle) => props.onChange({ subtitle })} rows={2} />
    </>
  );
}

const linkHint = 'A web address (https://…), mailto:, tel:, "#contact" for a part of the page, or "/login".';

const tabs = [
  { id: 'design', label: 'Design' },
  { id: 'header', label: 'Header' },
  { id: 'hero', label: 'Top banner' },
  { id: 'sections', label: 'Page order' },
  { id: 'stats', label: 'Results' },
  { id: 'programmes', label: 'Courses' },
  { id: 'features', label: 'Online classroom' },
  { id: 'achievers', label: 'Achievers' },
  { id: 'testimonials', label: 'Testimonials' },
  { id: 'faqs', label: 'FAQs' },
  { id: 'contact', label: 'Contact' },
  { id: 'login', label: 'Login page' },
  { id: 'footer', label: 'Footer' },
] as const;
type TabId = (typeof tabs)[number]['id'];

const sectionNames: Record<SiteSectionKey, string> = {
  stats: 'Results',
  programmes: 'Courses',
  features: 'Online classroom',
  achievers: 'Achievers',
  testimonials: 'Testimonials',
  faqs: 'FAQs',
  contact: 'Contact',
};

type ObjectKey = Exclude<keyof SiteContent, 'sections'>;
type Change = <K extends ObjectKey>(key: K, patch: Partial<SiteContent[K]>) => void;

// ---------------------------------------------------------------------------
// One editing tab at a time
// ---------------------------------------------------------------------------

function TabBody(props: { tab: TabId; draft: SiteContent; change: Change; setSections: (sections: SiteContent['sections']) => void }) {
  const { draft, change } = props;
  const { theme, brand, header, announcement, hero, contact, login, footer } = draft;

  switch (props.tab) {
    case 'design':
      return (
        <>
          <Panel title="Academy" description="The name, tagline and logo shown on the website and the login page.">
            <div className={grid}>
              <Text label="Academy name" value={brand.name} onChange={(name) => change('brand', { name })} />
              <Text label="Short name" value={brand.shortName} onChange={(shortName) => change('brand', { shortName })} />
              <Text label="Tagline" value={brand.tagline} onChange={(tagline) => change('brand', { tagline })} />
              <Text
                label="Logo address"
                value={brand.logoUrl}
                onChange={(logoUrl) => change('brand', { logoUrl })}
                hint='"/taa-logo.png" is the logo that comes with the website. Or the https:// address of an image.'
              />
            </div>
          </Panel>
          <Panel title="Colours" description="Used across the whole website. The banner and login page have white text, so keep their colours dark.">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Colour label="Main colour" value={theme.primary} onChange={(primary) => change('theme', { primary })} />
              <Colour label="Second colour" value={theme.accent} onChange={(accent) => change('theme', { accent })} />
              <Colour label="Highlight colour" value={theme.highlight} onChange={(highlight) => change('theme', { highlight })} />
              <Colour label="Banner gradient: start" value={theme.heroFrom} onChange={(heroFrom) => change('theme', { heroFrom })} />
              <Colour label="Banner gradient: end" value={theme.heroTo} onChange={(heroTo) => change('theme', { heroTo })} />
              <span className="hidden lg:block" />
              <Colour label="Login page gradient: start" value={theme.loginFrom} onChange={(loginFrom) => change('theme', { loginFrom })} />
              <Colour label="Login page gradient: end" value={theme.loginTo} onChange={(loginTo) => change('theme', { loginTo })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2" aria-hidden="true">
              <div
                className="rounded-xl px-4 py-6 text-sm font-semibold text-white"
                style={{ backgroundImage: `linear-gradient(120deg, ${theme.heroFrom}, ${theme.primary} 52%, ${theme.heroTo})` }}
              >
                Banner preview
              </div>
              <div
                className="rounded-xl px-4 py-6 text-sm font-semibold text-white"
                style={{ backgroundImage: `linear-gradient(130deg, ${theme.loginFrom}, ${theme.primary} 45%, ${theme.loginTo})` }}
              >
                Login page preview
              </div>
            </div>
          </Panel>
          <Panel title="Lettering and shape">
            <div className={grid}>
              <Choice label="Font" value={theme.font} options={SITE_FONTS} onChange={(font) => change('theme', { font })} />
              <Choice label="Corners of cards and buttons" value={theme.corners} options={SITE_CORNERS} onChange={(corners) => change('theme', { corners })} />
            </div>
          </Panel>
        </>
      );

    case 'header':
      return (
        <>
          <Panel title="Announcement strip" description="The thin coloured line above the header.">
            <Toggle label="Show the announcement" checked={announcement.visible} onChange={(visible) => change('announcement', { visible })} />
            <Text label="Announcement" value={announcement.text} onChange={(text) => change('announcement', { text })} />
            <div className={grid}>
              <Text label="Link text" value={announcement.linkLabel} onChange={(linkLabel) => change('announcement', { linkLabel })} />
              <Text label="Link address" value={announcement.linkUrl} onChange={(linkUrl) => change('announcement', { linkUrl })} hint={linkHint} />
            </div>
          </Panel>
          <Panel title="Header" description="The top row: logo, location, phone and the Login button.">
            <div className={grid}>
              <Text label="Location" value={header.locationLabel} onChange={(locationLabel) => change('header', { locationLabel })} />
              <Text label="Location link text" value={header.locationLinkLabel} onChange={(locationLinkLabel) => change('header', { locationLinkLabel })} />
              <Text label="Location link address" value={header.locationUrl} onChange={(locationUrl) => change('header', { locationUrl })} hint={linkHint} />
              <Text label="Phone number" value={header.phone} onChange={(phone) => change('header', { phone })} />
              <Text label="Login button text" value={header.loginLabel} onChange={(loginLabel) => change('header', { loginLabel })} />
            </div>
          </Panel>
          <Panel title="Extra menu links" description="Shown in the menu row after the parts of the page, for example Admissions.">
            <Items name="Link" items={header.extraLinks} max={6} blank={{ label: '', url: '', badge: '' }} onChange={(extraLinks) => change('header', { extraLinks })}>
              {(item, set) => (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Text label="Text" value={item.label} onChange={(label) => set({ label })} />
                  <Text label="Address" value={item.url} onChange={(url) => set({ url })} />
                  <Text label="Small badge (optional)" value={item.badge} onChange={(badge) => set({ badge })} />
                </div>
              )}
            </Items>
          </Panel>
        </>
      );

    case 'hero':
      return (
        <>
          <Panel title="Top banner" description="The first thing a visitor sees.">
            <Text label="Small label above the headline" value={hero.eyebrow} onChange={(eyebrow) => change('hero', { eyebrow })} />
            <Text label="Headline" value={hero.title} onChange={(title) => change('hero', { title })} />
            <Text label="Text under the headline" value={hero.subtitle} onChange={(subtitle) => change('hero', { subtitle })} rows={3} />
            <div className={grid}>
              <Text label="Main button text" value={hero.primaryLabel} onChange={(primaryLabel) => change('hero', { primaryLabel })} />
              <Text label="Main button address" value={hero.primaryUrl} onChange={(primaryUrl) => change('hero', { primaryUrl })} hint={linkHint} />
              <Text label="Second button text" value={hero.secondaryLabel} onChange={(secondaryLabel) => change('hero', { secondaryLabel })} />
              <Text label="Second button address" value={hero.secondaryUrl} onChange={(secondaryUrl) => change('hero', { secondaryUrl })} />
            </div>
            <Lines label="Short points under the buttons" name="Point" values={hero.points} max={6} onChange={(points) => change('hero', { points })} />
          </Panel>
          <Panel title="Goal tiles" description="The coloured tiles beside the headline, one for each goal students prepare for.">
            <Items name="Tile" items={hero.tiles} max={6} blank={{ title: '', detail: '', colour: theme.primary }} onChange={(tiles) => change('hero', { tiles })}>
              {(item, set) => (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Text label="Title" value={item.title} onChange={(title) => set({ title })} />
                  <Text label="Detail" value={item.detail} onChange={(detail) => set({ detail })} />
                  <Colour label="Colour" value={item.colour} onChange={(colour) => set({ colour })} />
                </div>
              )}
            </Items>
          </Panel>
        </>
      );

    case 'sections':
      return (
        <Panel
          title="Page order"
          description="The parts of the page below the banner: their order, whether they are shown, and their name in the menu. A part with no entries stays hidden."
        >
          <ul className="space-y-2">
            {draft.sections.map((section, index) => (
              <li key={section.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-canvas/50 px-4 py-3">
                <span className="w-36 text-sm font-semibold text-ink">{sectionNames[section.key]}</span>
                <input
                  type="text"
                  aria-label={`Menu name of ${sectionNames[section.key]}`}
                  value={section.navLabel}
                  onChange={(event) =>
                    props.setSections(
                      draft.sections.map((entry) => (entry.key === section.key ? { ...entry, navLabel: event.target.value } : entry)),
                    )
                  }
                  className="min-w-40 flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink"
                />
                <Toggle
                  label="Show"
                  checked={section.visible}
                  onChange={(visible) =>
                    props.setSections(draft.sections.map((entry) => (entry.key === section.key ? { ...entry, visible } : entry)))
                  }
                />
                <RowButtons
                  name={sectionNames[section.key]}
                  index={index}
                  count={draft.sections.length}
                  onMove={(to) => props.setSections(move(draft.sections, index, to))}
                />
              </li>
            ))}
          </ul>
        </Panel>
      );

    case 'stats':
      return (
        <Panel title="Results" description="Headline figures. Publish only figures the academy can stand behind.">
          <HeadingFields value={draft.stats} onChange={(patch) => change('stats', patch)} />
          <Items name="Figure" items={draft.stats.items} max={8} blank={{ value: '', label: '' }} onChange={(items) => change('stats', { items })}>
            {(item, set) => (
              <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                <Text label="Figure" value={item.value} onChange={(value) => set({ value })} />
                <Text label="What it counts" value={item.label} onChange={(label) => set({ label })} />
              </div>
            )}
          </Items>
        </Panel>
      );

    case 'programmes':
      return (
        <Panel title="Courses">
          <HeadingFields value={draft.programmes} onChange={(patch) => change('programmes', patch)} />
          <Items name="Course" items={draft.programmes.items} max={24} blank={{ name: '', audience: '', detail: '', badge: '' }} onChange={(items) => change('programmes', { items })}>
            {(item, set) => (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Text label="Course name" value={item.name} onChange={(name) => set({ name })} />
                  <Text label="Who it is for" value={item.audience} onChange={(audience) => set({ audience })} />
                  <Text label="Badge (optional)" value={item.badge} onChange={(badge) => set({ badge })} />
                </div>
                <Text label="Description" value={item.detail} onChange={(detail) => set({ detail })} rows={2} />
              </>
            )}
          </Items>
        </Panel>
      );

    case 'features':
      return (
        <Panel title="Online classroom" description="What the student and parent portals offer.">
          <HeadingFields value={draft.features} onChange={(patch) => change('features', patch)} />
          <Items name="Feature" items={draft.features.items} max={24} blank={{ icon: 'book' as const, title: '', detail: '' }} onChange={(items) => change('features', { items })}>
            {(item, set) => (
              <>
                <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                  <Choice label="Icon" value={item.icon} options={SITE_ICONS} onChange={(icon) => set({ icon })} />
                  <Text label="Title" value={item.title} onChange={(title) => set({ title })} />
                </div>
                <Text label="Description" value={item.detail} onChange={(detail) => set({ detail })} rows={2} />
              </>
            )}
          </Items>
        </Panel>
      );

    case 'achievers':
      return (
        <Panel title="Achievers" description="Students and what they achieved. Add only real students, with their agreement.">
          <HeadingFields value={draft.achievers} onChange={(patch) => change('achievers', patch)} />
          <Items name="Achiever" items={draft.achievers.items} max={24} blank={{ name: '', achievement: '', detail: '' }} onChange={(items) => change('achievers', { items })}>
            {(item, set) => (
              <div className="grid gap-3 sm:grid-cols-3">
                <Text label="Name" value={item.name} onChange={(name) => set({ name })} />
                <Text label="Achievement" value={item.achievement} onChange={(achievement) => set({ achievement })} />
                <Text label="Detail (optional)" value={item.detail} onChange={(detail) => set({ detail })} />
              </div>
            )}
          </Items>
        </Panel>
      );

    case 'testimonials':
      return (
        <Panel title="Testimonials" description="What students and parents have said. Add only real statements, with their agreement.">
          <HeadingFields value={draft.testimonials} onChange={(patch) => change('testimonials', patch)} />
          <Items name="Testimonial" items={draft.testimonials.items} max={24} blank={{ quote: '', name: '', role: '' }} onChange={(items) => change('testimonials', { items })}>
            {(item, set) => (
              <>
                <Text label="What they said" value={item.quote} onChange={(quote) => set({ quote })} rows={3} />
                <div className={grid}>
                  <Text label="Name" value={item.name} onChange={(name) => set({ name })} />
                  <Text label="Who they are (optional)" value={item.role} onChange={(role) => set({ role })} />
                </div>
              </>
            )}
          </Items>
        </Panel>
      );

    case 'faqs':
      return (
        <Panel title="Frequently asked questions">
          <HeadingFields value={draft.faqs} onChange={(patch) => change('faqs', patch)} />
          <Items name="Question" items={draft.faqs.items} max={24} blank={{ question: '', answer: '' }} onChange={(items) => change('faqs', { items })}>
            {(item, set) => (
              <>
                <Text label="Question" value={item.question} onChange={(question) => set({ question })} />
                <Text label="Answer" value={item.answer} onChange={(answer) => set({ answer })} rows={3} />
              </>
            )}
          </Items>
        </Panel>
      );

    case 'contact':
      return (
        <Panel title="Contact" description="Also shown in the footer.">
          <HeadingFields value={contact} onChange={(patch) => change('contact', patch)} />
          <Lines label="Address" name="Address line" values={contact.addressLines} max={6} onChange={(addressLines) => change('contact', { addressLines })} />
          <Lines label="Phone numbers" name="Phone number" values={contact.phones} max={6} onChange={(phones) => change('contact', { phones })} />
          <Lines label="Email addresses" name="Email address" values={contact.emails} max={6} onChange={(emails) => change('contact', { emails })} />
          <div className={grid}>
            <Text label="Opening hours (optional)" value={contact.hours} onChange={(hours) => change('contact', { hours })} />
            <Text label="Map link (optional)" value={contact.mapUrl} onChange={(mapUrl) => change('contact', { mapUrl })} />
            <Text label="Enquiry button text" value={contact.buttonLabel} onChange={(buttonLabel) => change('contact', { buttonLabel })} />
            <Text label="Enquiry button address" value={contact.buttonUrl} onChange={(buttonUrl) => change('contact', { buttonUrl })} hint={linkHint} />
          </div>
        </Panel>
      );

    case 'login':
      return (
        <Panel title="Login page" description="The page the Login button opens. Its gradient colours are under Design.">
          <div className={grid}>
            <Text label="Title" value={login.title} onChange={(title) => change('login', { title })} />
            <Text label="Text under the title" value={login.subtitle} onChange={(subtitle) => change('login', { subtitle })} />
            <Text label="Student option: name" value={login.studentLabel} onChange={(studentLabel) => change('login', { studentLabel })} />
            <Text label="Student option: detail" value={login.studentDetail} onChange={(studentDetail) => change('login', { studentDetail })} />
            <Text label="Parent option: name" value={login.guardianLabel} onChange={(guardianLabel) => change('login', { guardianLabel })} />
            <Text label="Parent option: detail" value={login.guardianDetail} onChange={(guardianDetail) => change('login', { guardianDetail })} />
            <Text label="Teacher option: name" value={login.teacherLabel} onChange={(teacherLabel) => change('login', { teacherLabel })} />
            <Text label="Teacher option: detail" value={login.teacherDetail} onChange={(teacherDetail) => change('login', { teacherDetail })} />
          </div>
          <Text label="Help text under the form" value={login.helpText} onChange={(helpText) => change('login', { helpText })} rows={2} />
          <Text
            label="Link to the admission form"
            value={login.applyLabel}
            onChange={(applyLabel) => change('login', { applyLabel })}
            hint="Shown under the sign-in form; it opens the admission form. Leave empty to hide it."
          />
          <Toggle label="Show a small link for the platform administrator" checked={login.showStaffLink} onChange={(showStaffLink) => change('login', { showStaffLink })} />
        </Panel>
      );

    case 'footer':
      return (
        <Panel title="Footer">
          <Text label="About the academy" value={footer.about} onChange={(about) => change('footer', { about })} rows={3} />
          <Text label="Copyright line" value={footer.copyright} onChange={(copyright) => change('footer', { copyright })} hint="The year is added in front automatically." />
          <Items name="Link" items={footer.links} max={12} blank={{ label: '', url: '' }} onChange={(links) => change('footer', { links })}>
            {(item, set) => (
              <div className={grid}>
                <Text label="Text" value={item.label} onChange={(label) => set({ label })} />
                <Text label="Address" value={item.url} onChange={(url) => set({ url })} />
              </div>
            )}
          </Items>
        </Panel>
      );
  }
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

/** Which tab a part of the content is edited on, to point at the tab that holds a mistake. */
const tabOf: Record<keyof SiteContent, TabId> = {
  brand: 'design',
  theme: 'design',
  announcement: 'header',
  header: 'header',
  hero: 'hero',
  sections: 'sections',
  stats: 'stats',
  programmes: 'programmes',
  features: 'features',
  achievers: 'achievers',
  testimonials: 'testimonials',
  faqs: 'faqs',
  contact: 'contact',
  login: 'login',
  footer: 'footer',
};

interface Problem {
  tab: TabId;
  text: string;
}

/** What is wrong with the draft, in words, with the tab to fix it on. */
function problemsIn(draft: SiteContent): Problem[] {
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

const same = (a: SiteContent, b: SiteContent) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The editor for the public welcome website: every text, list, link and colour on it.
 * Saving replaces the published content at once. The API accepts it from a platform
 * administrator only and checks every value again.
 */
export function WebsitePage() {
  const session = useSession();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabId>('design');
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const messages = useRef<HTMLDivElement>(null);

  const saved = useQuery({
    queryKey: ['site-content'],
    queryFn: async () => (await apiGet('/site/content', siteContentResponseSchema)).data,
    enabled: session.user.isSystemAdmin,
  });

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

  const save = useMutation({
    mutationFn: async (content: SiteContent) =>
      (await apiSend('PUT', '/site/content', content, siteContentResponseSchema)).data,
    onSuccess: (content) => {
      queryClient.setQueryData(['site-content'], content);
      setDraft(content);
      showToast('Website updated');
    },
  });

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
