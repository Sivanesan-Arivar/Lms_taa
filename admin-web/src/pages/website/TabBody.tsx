// Shows the editor for the selected website tab, one tab at a time.
import type { SiteContent } from '../../contracts';
import { ContactEditor, FooterEditor, LoginEditor } from './editors/ClosingEditors';
import { DesignEditor } from './editors/DesignEditor';
import { HeaderEditor } from './editors/HeaderEditor';
import { HeroEditor } from './editors/HeroEditor';
import {
  AchieversEditor,
  FaqsEditor,
  FeaturesEditor,
  ProgrammesEditor,
  StatsEditor,
  TestimonialsEditor,
} from './editors/ListEditors';
import { PageOrderEditor } from './editors/PageOrderEditor';
import { AboutEditor, FacultyEditor, GalleryEditor } from './editors/PageEditors';
import { PicturesEditor } from './editors/PicturesEditor';
import { SeoEditor } from './editors/SeoEditor';
import type { Change, TabId } from './tabs';

export function TabBody(props: { tab: TabId; draft: SiteContent; change: Change; setSections: (sections: SiteContent['sections']) => void }) {
  const { draft, change } = props;

  switch (props.tab) {
    case 'design':
      return <DesignEditor draft={draft} change={change} />;
    case 'header':
      return <HeaderEditor draft={draft} change={change} />;
    case 'hero':
      return <HeroEditor draft={draft} change={change} />;
    case 'sections':
      return <PageOrderEditor draft={draft} setSections={props.setSections} />;
    case 'stats':
      return <StatsEditor draft={draft} change={change} />;
    case 'programmes':
      return <ProgrammesEditor draft={draft} change={change} />;
    case 'features':
      return <FeaturesEditor draft={draft} change={change} />;
    case 'achievers':
      return <AchieversEditor draft={draft} change={change} />;
    case 'testimonials':
      return <TestimonialsEditor draft={draft} change={change} />;
    case 'faqs':
      return <FaqsEditor draft={draft} change={change} />;
    case 'contact':
      return <ContactEditor draft={draft} change={change} />;
    case 'login':
      return <LoginEditor draft={draft} change={change} />;
    case 'footer':
      return <FooterEditor draft={draft} change={change} />;
    case 'about':
      return <AboutEditor draft={draft} change={change} />;
    case 'faculty':
      return <FacultyEditor draft={draft} change={change} />;
    case 'gallery':
      return <GalleryEditor draft={draft} change={change} />;
    case 'seo':
      return <SeoEditor draft={draft} change={change} />;
    case 'pictures':
      return <PicturesEditor />;
  }
}
