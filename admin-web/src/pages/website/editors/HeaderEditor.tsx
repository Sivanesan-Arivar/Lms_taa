// Header tab: announcement strip, header row and extra menu links.
import { Panel, Text, Toggle } from '../fields';
import { Items } from '../lists';
import { grid } from '../styles';
import { linkHint, type TabProps } from '../tabs';

export function HeaderEditor({ draft, change }: TabProps) {
  const { header, announcement } = draft;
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
}
