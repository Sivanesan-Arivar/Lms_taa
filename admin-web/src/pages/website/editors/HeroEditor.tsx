// Top banner tab: headline, buttons, short points and goal tiles.
import { Colour, Panel, Text } from '../fields';
import { Items, Lines } from '../lists';
import { grid } from '../styles';
import { linkHint, type TabProps } from '../tabs';

export function HeroEditor({ draft, change }: TabProps) {
  const { theme, hero } = draft;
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
}
