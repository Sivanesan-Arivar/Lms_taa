// Tabs for the end of the site: contact details, the login page and the footer.
import { HeadingFields, Panel, Text, Toggle } from '../fields';
import { Items, Lines } from '../lists';
import { grid } from '../styles';
import { linkHint, type TabProps } from '../tabs';

export function ContactEditor({ draft, change }: TabProps) {
  const { contact } = draft;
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
}

export function LoginEditor({ draft, change }: TabProps) {
  const { login } = draft;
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
}

export function FooterEditor({ draft, change }: TabProps) {
  const { footer } = draft;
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
