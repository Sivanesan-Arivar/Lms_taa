// Design tab: academy name and logo, colours with previews, font and corners.
import { SITE_CORNERS, SITE_FONTS } from '../../../contracts';
import { Choice, Colour, Panel, Text } from '../fields';
import { ImageField } from '../ImageField';
import { grid } from '../styles';
import type { TabProps } from '../tabs';

export function DesignEditor({ draft, change }: TabProps) {
  const { theme, brand } = draft;
  return (
    <>
      <Panel title="Academy" description="The name, tagline and logo shown on the website and the login page.">
        <div className={grid}>
          <Text label="Academy name" value={brand.name} onChange={(name) => change('brand', { name })} />
          <Text label="Short name" value={brand.shortName} onChange={(shortName) => change('brand', { shortName })} />
          <Text label="Tagline" value={brand.tagline} onChange={(tagline) => change('brand', { tagline })} />
          <ImageField
            label="Logo"
            value={brand.logoUrl}
            onChange={(logoUrl) => change('brand', { logoUrl })}
            required
            hint='"/taa-logo.png" is the logo that comes with the website. Upload another, or paste the https:// address of an image.'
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
}
