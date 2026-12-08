import { useEffect, useState } from 'react';
import { apiUrl } from '../config/portals';
import { defaultSiteContent, siteContentResponseSchema, siteContentSchema, type SiteContent } from '../contracts';

/*
 * The last content this browser received, so a returning visitor sees the site at once
 * instead of a blank page. It is the same public content every visitor gets; nothing about
 * a person or a session is ever stored here.
 */
const CACHE_KEY = 'welcome-site-content';

function cachedContent(): SiteContent | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = siteContentSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function remember(content: SiteContent): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(content));
  } catch {
    // Storage is full or switched off: the site simply loads its content each visit.
  }
}

async function fetchContent(signal: AbortSignal): Promise<SiteContent> {
  const response = await fetch(`${apiUrl}/site/content`, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Website content request failed with status ${response.status}`);
  return siteContentResponseSchema.parse(await response.json()).data;
}

/**
 * The content to show: null only on a first visit while it is being fetched. When the API
 * cannot be reached, the built-in content is shown so the site is never empty.
 */
export function useSiteContent(): SiteContent | null {
  const [content, setContent] = useState<SiteContent | null>(cachedContent);

  useEffect(() => {
    const controller = new AbortController();
    fetchContent(controller.signal)
      .then((fresh) => {
        remember(fresh);
        setContent(fresh);
      })
      .catch(() => {
        if (!controller.signal.aborted) setContent((shown) => shown ?? defaultSiteContent);
      });
    return () => controller.abort();
  }, []);

  return content;
}
