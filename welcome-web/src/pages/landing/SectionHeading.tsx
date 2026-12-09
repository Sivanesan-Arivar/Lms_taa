// The eyebrow, title and subtitle at the top of each landing-page section.

interface HeadingValue {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export function SectionHeading({ value, light }: { value: HeadingValue; light?: boolean }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {value.eyebrow && (
        <p className={`text-xs font-semibold uppercase tracking-widest ${light ? 'text-white/80' : 'text-accent'}`}>
          {value.eyebrow}
        </p>
      )}
      <h2 className={`mt-2 text-2xl font-semibold sm:text-3xl ${light ? 'text-white' : 'text-ink'}`}>{value.title}</h2>
      {value.subtitle && (
        <p className={`mt-3 text-sm sm:text-base ${light ? 'text-white/85' : 'text-muted'}`}>{value.subtitle}</p>
      )}
    </div>
  );
}
