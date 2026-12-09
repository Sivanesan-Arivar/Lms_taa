// The "Already studying with us?" band with the student and parent login buttons.
import type { SiteContent } from '../../contracts';

interface SignInBandProps {
  brand: SiteContent['brand'];
  login: SiteContent['login'];
}

export function SignInBand({ brand, login }: SignInBandProps) {
  return (
    <section aria-label="Sign in" className="site-band text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-12">
        <div>
          <h2 className="text-2xl font-semibold">Already studying with {brand.shortName}?</h2>
          {login.subtitle && <p className="mt-1.5 text-sm text-white/85">{login.subtitle}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href="/login?portal=student"
            className="inline-flex items-center justify-center rounded-lg bg-white px-6 py-3 text-sm font-semibold text-primary-strong hover:bg-primary-soft"
          >
            {login.studentLabel}
          </a>
          <a
            href="/login?portal=guardian"
            className="inline-flex items-center justify-center rounded-lg border border-white/60 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
          >
            {login.guardianLabel}
          </a>
        </div>
      </div>
    </section>
  );
}
