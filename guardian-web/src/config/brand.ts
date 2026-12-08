/** The academy this installation is branded for. The logo file is in public/. */
export const brand = {
  productName: 'Thamarai Achievers Academy',
  shortName: 'TAA',
  tagline: 'Winning Through Knowledge',
  logo: '/taa-logo.png',
  portalName: 'Guardian Portal',
  /** Which portal this application is. Sent at sign-in so the matching membership starts active. */
  portal: 'guardian',
  audience: 'parents and guardians',
} as const;
