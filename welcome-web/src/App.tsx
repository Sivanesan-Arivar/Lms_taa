// Routes only: picks the page for the browser path and keeps the design and search details in step.
import { useEffect } from 'react';
import { useSiteContent } from './content/siteContent';
import { applyTheme } from './content/theme';
import { applySeo, routeFor } from './lib/seo';
import { AboutPage } from './pages/about';
import { AdmissionPage } from './pages/admission/AdmissionPage';
import { FacultyPage } from './pages/faculty';
import { GalleryPage } from './pages/gallery';
import { LandingPage } from './pages/landing';
import { LoginPage } from './pages/login/LoginPage';

/**
 * The website, its About, Faculty and Gallery pages, the login page its Login button opens,
 * and the admission form.
 */
export function App() {
  const content = useSiteContent();
  const route = routeFor(window.location.pathname);

  useEffect(() => {
    if (!content) return;
    applyTheme(content.theme);
    applySeo(content, route);
  }, [content, route]);

  if (!content) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-white text-sm text-muted">
        Loading…
      </div>
    );
  }

  switch (route) {
    case 'login':
      return <LoginPage content={content} />;
    case 'admission':
      return <AdmissionPage content={content} />;
    case 'about':
      return <AboutPage content={content} />;
    case 'faculty':
      return <FacultyPage content={content} />;
    case 'gallery':
      return <GalleryPage content={content} />;
    case 'home':
      return <LandingPage content={content} />;
  }
}
