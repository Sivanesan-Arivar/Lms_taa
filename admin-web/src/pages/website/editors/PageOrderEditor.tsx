// Page order tab: order, visibility and menu name of the parts below the banner.
import type { SiteContent } from '../../../contracts';
import { Panel, Toggle } from '../fields';
import { move, RowButtons } from '../lists';
import { sectionNames } from '../tabs';

export function PageOrderEditor(props: { draft: SiteContent; setSections: (sections: SiteContent['sections']) => void }) {
  const { draft } = props;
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
}
