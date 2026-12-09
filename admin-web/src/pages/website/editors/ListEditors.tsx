// Tabs for the listed parts of the page: results, courses, online classroom, achievers, testimonials and FAQs.
import { SITE_ICONS } from '../../../contracts';
import { Choice, HeadingFields, Panel, Text } from '../fields';
import { Items } from '../lists';
import { grid } from '../styles';
import type { TabProps } from '../tabs';

export function StatsEditor({ draft, change }: TabProps) {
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
}

export function ProgrammesEditor({ draft, change }: TabProps) {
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
}

export function FeaturesEditor({ draft, change }: TabProps) {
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
}

export function AchieversEditor({ draft, change }: TabProps) {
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
}

export function TestimonialsEditor({ draft, change }: TabProps) {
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
}

export function FaqsEditor({ draft, change }: TabProps) {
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
}
