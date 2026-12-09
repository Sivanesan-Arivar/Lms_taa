import { useEffect } from 'react';
import { useSiteContent } from './content/siteContent';
import { applyTheme } from './content/theme';
import { LandingPage } from './pages/landing/LandingPage';
import { AdmissionPage } from './pages/admission/AdmissionPage';
import { LoginPage } from './pages/login/LoginPage';

/** Three pages: the website itself, the login page its Login button opens, and the admission form. */
export function App() {
  const content = useSiteContent();

  useEffect(() => {
    if (content) applyTheme(content.theme, content.brand.name);
  }, [content]);

  if (!content) {
    return (
      <div role="status" className="flex min-h-screen items-center justify-center bg-white text-sm text-muted">
        Loading…
      </div>
    );
  }

  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/login') return <LoginPage content={content} />;
  if (path === '/admission') return <AdmissionPage content={content} />;
  return <LandingPage content={content} />;
}
