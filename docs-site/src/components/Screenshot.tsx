// A captured screen of the app: the image links to the full-size file, with a caption below.
import React from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';

interface Props {
  /** File name under static/img/screens, for example "student/dashboard.png". */
  src: string;
  alt: string;
  caption?: string;
  /** Phone-width capture: shown narrower and centred. */
  phone?: boolean;
}

export default function Screenshot({ src, alt, caption, phone = false }: Props): React.ReactElement {
  const url = useBaseUrl(`/img/screens/${src}`);
  return (
    <figure className={phone ? 'screenshot screenshot--phone' : 'screenshot'}>
      <a href={url} target="_blank" rel="noopener noreferrer" title="Open full size">
        <img src={url} alt={alt} loading="lazy" />
      </a>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
