// Tabs for the website's own pages: About, Faculty and Gallery. Each can be shown or hidden,
// and appears in the website menu under its menu name.
import { ImagePlus } from 'lucide-react';
import { useId, useState } from 'react';
import { HeadingFields, Panel, Text, Toggle } from '../fields';
import { ImageField, SITE_IMAGE_ACCEPT, siteImageProblem } from '../ImageField';
import { useUploadSiteImage } from '../hooks';
import { Items } from '../lists';
import { grid, smallButton } from '../styles';
import type { TabProps } from '../tabs';

const websiteUrl = (import.meta.env.VITE_WELCOME_URL ?? 'http://localhost:5170').replace(/\/+$/, '');

/** Show or hide a page, its name in the menu, and where it lives. */
function PageSwitch(props: { path: string; visible: boolean; navLabel: string; onChange: (patch: { visible?: boolean; navLabel?: string }) => void }) {
  return (
    <div className="grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Toggle label="Show this page on the website" checked={props.visible} onChange={(visible) => props.onChange({ visible })} />
        <p className="text-xs text-muted">
          Address:{' '}
          <a href={`${websiteUrl}${props.path}`} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
            {props.path}
          </a>
          {props.visible ? '' : ' (hidden until you tick the box and save)'}
        </p>
      </div>
      <Text label="Name in the menu" value={props.navLabel} onChange={(navLabel) => props.onChange({ navLabel })} />
    </div>
  );
}

export function AboutEditor({ draft, change }: TabProps) {
  const about = draft.about;
  return (
    <>
      <Panel title="About page" description="The academy's story, what it stands for and a few figures.">
        <PageSwitch path="/about" visible={about.visible} navLabel={about.navLabel} onChange={(patch) => change('about', patch)} />
        <HeadingFields value={about} onChange={(patch) => change('about', patch)} />
        <ImageField
          label="Picture beside the story (optional)"
          value={about.imageUrl}
          onChange={(imageUrl) => change('about', { imageUrl })}
          hint="A photo of the building, a classroom or the founder."
        />
      </Panel>
      <Panel title="The story" description="One box per paragraph.">
        <Items name="Paragraph" items={about.paragraphs} max={12} blank="" onChange={(paragraphs) => change('about', { paragraphs })}>
          {(item, _set, replace) => <Text label="Paragraph" value={item} onChange={replace} rows={4} />}
        </Items>
      </Panel>
      <Panel title="Mission and vision" description="Leave empty to hide.">
        <div className={grid}>
          <Text label="Mission" value={about.mission} onChange={(mission) => change('about', { mission })} rows={3} />
          <Text label="Vision" value={about.vision} onChange={(vision) => change('about', { vision })} rows={3} />
        </div>
      </Panel>
      <Panel title="Highlights" description='Short figures such as "15+ years" or "2,000+ students". Only figures the academy can stand behind.'>
        <Items name="Highlight" items={about.highlights} max={6} blank={{ value: '', label: '' }} onChange={(highlights) => change('about', { highlights })}>
          {(item, set) => (
            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
              <Text label="Figure" value={item.value} onChange={(value) => set({ value })} />
              <Text label="What it counts" value={item.label} onChange={(label) => set({ label })} />
            </div>
          )}
        </Items>
      </Panel>
    </>
  );
}

export function FacultyEditor({ draft, change }: TabProps) {
  const faculty = draft.faculty;
  return (
    <Panel title="Faculty page" description="The teachers, with a photo, subject and qualifications. Add only staff who agree to be shown.">
      <PageSwitch path="/faculty" visible={faculty.visible} navLabel={faculty.navLabel} onChange={(patch) => change('faculty', patch)} />
      <HeadingFields value={faculty} onChange={(patch) => change('faculty', patch)} />
      <Items
        name="Teacher"
        items={faculty.items}
        max={60}
        blank={{ name: '', subject: '', qualification: '', experience: '', photoUrl: '', bio: '' }}
        onChange={(items) => change('faculty', { items })}
      >
        {(item, set) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Text label="Name" value={item.name} onChange={(name) => set({ name })} />
              <Text label="Subject" value={item.subject} onChange={(subject) => set({ subject })} />
              <Text label="Qualification" value={item.qualification} onChange={(qualification) => set({ qualification })} />
              <Text label="Experience" value={item.experience} onChange={(experience) => set({ experience })} hint='For example "12 years".' />
            </div>
            <ImageField label="Photo (optional)" value={item.photoUrl} onChange={(photoUrl) => set({ photoUrl })} hint="A square photo looks best. Without one, the initials are shown." />
            <Text label="A few words (optional)" value={item.bio} onChange={(bio) => set({ bio })} rows={2} />
          </>
        )}
      </Items>
    </Panel>
  );
}

export function GalleryEditor({ draft, change }: TabProps) {
  const gallery = draft.gallery;
  const upload = useUploadSiteImage();
  const fileId = useId();
  const [progress, setProgress] = useState('');
  const [problems, setProblems] = useState<string[]>([]);

  /** Uploads several photos one after another and adds each to the gallery. */
  async function addMany(files: File[]) {
    const found: string[] = [];
    const added: typeof gallery.items = [];
    for (const [index, file] of files.entries()) {
      const wrong = siteImageProblem(file);
      if (wrong) {
        found.push(wrong);
        continue;
      }
      setProgress(`Uploading ${index + 1} of ${files.length}…`);
      try {
        const image = await upload.mutateAsync(file);
        added.push({ imageUrl: image.url, caption: '', album: '' });
      } catch {
        found.push(`${file.name} could not be uploaded.`);
      }
    }
    setProgress('');
    setProblems(found);
    if (added.length > 0) change('gallery', { items: [...gallery.items, ...added].slice(0, 120) });
  }

  return (
    <Panel title="Gallery page" description="Photos of classes, events and celebrations. Group them with an album name.">
      <PageSwitch path="/gallery" visible={gallery.visible} navLabel={gallery.navLabel} onChange={(patch) => change('gallery', patch)} />
      <HeadingFields value={gallery} onChange={(patch) => change('gallery', patch)} />
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line p-4">
        <label htmlFor={fileId} className={`${smallButton} cursor-pointer ${progress ? 'pointer-events-none opacity-40' : ''}`}>
          <ImagePlus size={14} aria-hidden="true" /> Add photos
        </label>
        <input
          id={fileId}
          type="file"
          multiple
          accept={SITE_IMAGE_ACCEPT}
          className="sr-only"
          aria-label="Choose photos for the gallery"
          onChange={(event) => {
            void addMany([...(event.target.files ?? [])]);
            event.target.value = '';
          }}
        />
        <span className="text-xs text-muted" role="status">
          {progress || 'Choose several photos at once; each is added below. Save to publish.'}
        </span>
      </div>
      {problems.length > 0 && (
        <ul role="alert" className="list-disc rounded-lg bg-danger-soft py-2 pl-8 pr-3 text-xs text-danger">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      <Items name="Photo" items={gallery.items} max={120} blank={{ imageUrl: '', caption: '', album: '' }} onChange={(items) => change('gallery', { items })}>
        {(item, set) => (
          <>
            <ImageField label="Photo" value={item.imageUrl} onChange={(imageUrl) => set({ imageUrl })} required />
            <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
              <Text label="Caption (optional)" value={item.caption} onChange={(caption) => set({ caption })} />
              <Text label="Album (optional)" value={item.album} onChange={(album) => set({ album })} hint='For example "Annual day".' />
            </div>
          </>
        )}
      </Items>
    </Panel>
  );
}
