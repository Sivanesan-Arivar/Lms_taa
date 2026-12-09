// Search engines tab: the title and description Google shows, the link preview on WhatsApp and
// Facebook, the site's public address and its town, with a preview of the search result.
import { Panel, Text } from '../fields';
import { ImageField } from '../ImageField';
import { grid } from '../styles';
import type { TabProps } from '../tabs';

/** Lengths search engines show before cutting text off. */
const TITLE_SHOWN = 60;
const DESCRIPTION_SHOWN = 160;

function Counter(props: { length: number; shown: number }) {
  const over = props.length > props.shown;
  return (
    <span className={`text-xs ${over ? 'text-warning' : 'text-muted'}`}>
      {props.length} characters{over ? ` — search engines show about ${props.shown}` : ''}
    </span>
  );
}

export function SeoEditor({ draft, change }: TabProps) {
  const seo = draft.seo;
  const address = seo.siteUrl || 'https://www.your-academy.org';
  return (
    <>
      <Panel
        title="Search results"
        description="How the website appears on Google and other search engines. Write it for parents searching for coaching nearby."
      >
        <div>
          <Text label="Title" value={seo.title} onChange={(title) => change('seo', { title })} />
          <Counter length={seo.title.length} shown={TITLE_SHOWN} />
        </div>
        <div>
          <Text label="Description" value={seo.description} onChange={(description) => change('seo', { description })} rows={3} />
          <Counter length={seo.description.length} shown={DESCRIPTION_SHOWN} />
        </div>
        <Text
          label="Keywords"
          value={seo.keywords}
          onChange={(keywords) => change('seo', { keywords })}
          hint="Separated by commas, for example: NEET coaching Thanjavur, JEE coaching Thanjavur."
        />
        <figure aria-label="Search result preview" className="rounded-xl border border-line bg-white p-4">
          <figcaption className="text-xs font-semibold uppercase tracking-wide text-muted">Preview</figcaption>
          <p className="mt-2 truncate text-xs text-success">{address}</p>
          <p className="truncate text-lg text-[#1a0dab]">{seo.title.slice(0, TITLE_SHOWN) || 'Title'}</p>
          <p className="line-clamp-2 text-sm text-muted">{seo.description.slice(0, DESCRIPTION_SHOWN) || 'Description'}</p>
        </figure>
      </Panel>
      <Panel title="Address and place" description="Used for links that search engines index and for searches such as “coaching near me”.">
        <Text
          label="Website address"
          value={seo.siteUrl}
          onChange={(siteUrl) => change('seo', { siteUrl: siteUrl.trim().replace(/\/+$/, '') })}
          hint="The public address of the website, for example https://www.thamaraiachieversacademy.org. Leave empty until the domain is ready."
        />
        <div className={grid}>
          <Text label="Town or city" value={seo.city} onChange={(city) => change('seo', { city })} />
          <Text label="State" value={seo.region} onChange={(region) => change('seo', { region })} />
        </div>
      </Panel>
      <Panel title="Link preview" description="The picture shown when someone shares the website on WhatsApp, Facebook or elsewhere.">
        <ImageField
          label="Share picture (optional)"
          value={seo.shareImageUrl}
          onChange={(shareImageUrl) => change('seo', { shareImageUrl })}
          hint="A wide picture works best (1200 × 630 pixels). Without one, the logo is used."
        />
      </Panel>
    </>
  );
}
