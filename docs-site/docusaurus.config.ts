// Docusaurus configuration for the LMS documentation website.
import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';
import type * as OpenApiPlugin from 'docusaurus-plugin-openapi-docs';
import { themes as prismThemes } from 'prism-react-renderer';

// Public address of this site (sitemap, link previews). Set DOCS_URL when building for a server.
const siteUrl = process.env.DOCS_URL ?? 'http://localhost:5180';

const config: Config = {
  title: 'Thamarai Achievers Academy LMS',
  tagline: 'User, administrator, developer and deployment documentation',
  favicon: 'img/favicon.ico',
  url: siteUrl,
  baseUrl: '/',
  trailingSlash: false,

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'warn',

  i18n: { defaultLocale: 'en', locales: ['en'] },

  markdown: {
    mermaid: true,
    hooks: { onBrokenMarkdownLinks: 'throw' },
  },

  presets: [
    [
      'classic',
      {
        docs: {
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          docItemComponent: '@theme/ApiItem',
        },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
        sitemap: { changefreq: 'weekly', priority: 0.5 },
      } satisfies Preset.Options,
    ],
  ],

  plugins: [
    [
      'docusaurus-plugin-openapi-docs',
      {
        id: 'api',
        docsPluginId: 'classic',
        config: {
          lms: {
            specPath: 'static/openapi.json',
            outputDir: 'docs/developer/api-reference',
            sidebarOptions: { groupPathsBy: 'tag', categoryLinkSource: 'tag' },
            hideSendButton: true,
          } satisfies OpenApiPlugin.Options,
        },
      },
    ],
  ],

  themes: [
    '@docusaurus/theme-mermaid',
    'docusaurus-theme-openapi-docs',
    [
      '@easyops-cn/docusaurus-search-local',
      {
        hashed: true,
        docsRouteBasePath: '/',
        indexBlog: false,
        highlightSearchTermsOnTargetPage: true,
        searchResultLimits: 10,
        explicitSearchResultPath: true,
      },
    ],
  ],

  themeConfig: {
    image: 'img/taa-logo.png',
    colorMode: { respectPrefersColorScheme: true },
    docs: { sidebar: { hideable: true, autoCollapseCategories: true } },
    navbar: {
      title: 'TAA LMS Docs',
      logo: { alt: 'Thamarai Achievers Academy', src: 'img/taa-logo.png' },
      items: [
        { type: 'docSidebar', sidebarId: 'users', position: 'left', label: 'User guide' },
        { type: 'docSidebar', sidebarId: 'admins', position: 'left', label: 'Administration' },
        { type: 'docSidebar', sidebarId: 'workflows', position: 'left', label: 'Workflows' },
        { type: 'docSidebar', sidebarId: 'developers', position: 'left', label: 'Developers' },
        { type: 'docSidebar', sidebarId: 'deployment', position: 'left', label: 'Deployment' },
        { to: '/faq', label: 'FAQ', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Use',
          items: [
            { label: 'Getting started', to: '/getting-started' },
            { label: 'Student guide', to: '/user-guide/student' },
            { label: 'Parent guide', to: '/user-guide/guardian' },
            { label: 'Teacher guide', to: '/user-guide/teacher' },
          ],
        },
        {
          title: 'Run',
          items: [
            { label: 'Administration', to: '/admin-guide' },
            { label: 'Deployment', to: '/deployment' },
            { label: 'Troubleshooting', to: '/deployment/troubleshooting' },
          ],
        },
        {
          title: 'Build',
          items: [
            { label: 'Architecture', to: '/developer' },
            { label: 'API reference', to: '/developer/api-reference/lms-api' },
            { label: 'FAQ', to: '/faq' },
          ],
        },
      ],
      copyright: 'Thamarai Achievers Academy LMS documentation.',
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['bash', 'powershell', 'json', 'yaml', 'nginx', 'docker', 'sql'],
    },
    mermaid: { theme: { light: 'neutral', dark: 'dark' } },
  } satisfies Preset.ThemeConfig,
};

export default config;
