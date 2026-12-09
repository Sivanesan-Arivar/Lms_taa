// The About, Faculty and Gallery pages, and the menu links to them.
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultSiteContent, type SiteContent } from '../contracts';
import { AboutPage } from '../pages/about';
import { FacultyPage } from '../pages/faculty';
import { GalleryPage } from '../pages/gallery';
import { LandingPage } from '../pages/landing';

const withPages = (changes: Partial<Pick<SiteContent, 'about' | 'faculty' | 'gallery'>>): SiteContent => ({
  ...defaultSiteContent,
  ...changes,
});

const faculty: SiteContent['faculty'] = {
  ...defaultSiteContent.faculty,
  visible: true,
  items: [
    { name: 'Priya Raman', subject: 'Physics', qualification: 'M.Sc., B.Ed.', experience: '12 years', photoUrl: '', bio: 'Makes mechanics simple.' },
    { name: 'Arun Kumar', subject: 'Chemistry', qualification: 'M.Sc.', experience: '8 years', photoUrl: 'https://cdn.example.org/arun.jpg', bio: '' },
  ],
};

const gallery: SiteContent['gallery'] = {
  ...defaultSiteContent.gallery,
  visible: true,
  items: [
    { imageUrl: 'https://cdn.example.org/1.jpg', caption: 'Annual day', album: 'Events' },
    { imageUrl: 'https://cdn.example.org/2.jpg', caption: 'Physics lab', album: 'Classrooms' },
    { imageUrl: 'https://cdn.example.org/3.jpg', caption: 'Prize giving', album: 'Events' },
  ],
};

describe('About page', () => {
  it('shows the story, highlights and mission from the content', () => {
    const content = withPages({
      about: {
        ...defaultSiteContent.about,
        imageUrl: 'https://cdn.example.org/campus.jpg',
        highlights: [{ value: '15+', label: 'years of coaching' }],
        mission: 'Every student ready for the examination.',
        vision: '',
      },
    });
    render(<AboutPage content={content} />);

    expect(screen.getByRole('heading', { level: 1, name: defaultSiteContent.about.title })).toBeInTheDocument();
    expect(screen.getByText(defaultSiteContent.about.paragraphs[0]!)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: defaultSiteContent.about.title })).toHaveAttribute('src', 'https://cdn.example.org/campus.jpg');
    expect(screen.getByText('15+')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Our mission' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Our vision' })).not.toBeInTheDocument();
  });

  it('says the page is not available when it is switched off', () => {
    render(<AboutPage content={withPages({ about: { ...defaultSiteContent.about, visible: false } })} />);

    expect(screen.getByRole('heading', { name: 'This page is not available' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to the home page/ })).toHaveAttribute('href', '/');
    expect(screen.queryByText(defaultSiteContent.about.paragraphs[0]!)).not.toBeInTheDocument();
  });
});

describe('Faculty page', () => {
  it('shows a card per teacher, with initials when there is no photo', () => {
    render(<FacultyPage content={withPages({ faculty })} />);

    expect(screen.getByRole('heading', { name: 'Priya Raman' })).toBeInTheDocument();
    expect(screen.getByText('PR')).toBeInTheDocument();
    expect(screen.getByText('M.Sc., B.Ed.')).toBeInTheDocument();
    expect(screen.getByText('12 years')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Photo of Arun Kumar' })).toHaveAttribute('loading', 'lazy');
  });

  it('filters by subject', () => {
    render(<FacultyPage content={withPages({ faculty })} />);

    const chips = screen.getByRole('group', { name: 'Filter by subject' });
    fireEvent.click(within(chips).getByRole('button', { name: 'Chemistry' }));
    expect(screen.queryByRole('heading', { name: 'Priya Raman' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Arun Kumar' })).toBeInTheDocument();
    expect(within(chips).getByRole('button', { name: 'Chemistry' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('is not available while switched off (the default)', () => {
    render(<FacultyPage content={defaultSiteContent} />);
    expect(screen.getByRole('heading', { name: 'This page is not available' })).toBeInTheDocument();
  });
});

describe('Gallery page', () => {
  it('opens a picture large, moves with the arrow keys and closes with Escape', () => {
    render(<GalleryPage content={withPages({ gallery })} />);

    const opener = screen.getByRole('button', { name: 'Open Annual day' });
    fireEvent.click(opener);
    const viewer = screen.getByRole('dialog', { name: 'Annual day' });
    expect(within(viewer).getByRole('button', { name: 'Close picture' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: 'Physics lab' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(screen.getByRole('dialog', { name: 'Prize giving' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open Prize giving' })).toHaveFocus();
  });

  it('loads pictures lazily and filters by album', () => {
    render(<GalleryPage content={withPages({ gallery })} />);

    expect(screen.getByRole('img', { name: 'Annual day' })).toHaveAttribute('loading', 'lazy');
    fireEvent.click(within(screen.getByRole('group', { name: 'Filter by album' })).getByRole('button', { name: 'Classrooms' }));
    expect(screen.queryByRole('img', { name: 'Annual day' })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Physics lab' })).toBeInTheDocument();
  });

  it('says when there are no pictures yet', () => {
    render(<GalleryPage content={withPages({ gallery: { ...gallery, items: [] } })} />);
    expect(screen.getByRole('status')).toHaveTextContent('Pictures will be added here soon.');
  });
});

describe('Menus', () => {
  it('link only to the pages that are switched on, by their menu names', () => {
    const content = withPages({
      about: { ...defaultSiteContent.about, navLabel: 'Our story' },
      faculty,
      gallery: { ...gallery, visible: false },
    });
    render(<LandingPage content={content} />);

    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: 'Our story' })).toHaveAttribute('href', '/about');
    expect(within(nav).getByRole('link', { name: 'Faculty' })).toHaveAttribute('href', '/faculty');
    expect(within(nav).queryByRole('link', { name: 'Gallery' })).not.toBeInTheDocument();

    const footer = screen.getByRole('navigation', { name: 'Explore' });
    expect(within(footer).getByRole('link', { name: 'Faculty' })).toHaveAttribute('href', '/faculty');
    expect(within(footer).queryByRole('link', { name: 'Gallery' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const menu = screen.getByRole('navigation', { name: 'Menu' });
    expect(within(menu).getByRole('link', { name: 'Our story' })).toHaveAttribute('href', '/about');
    expect(within(menu).queryByRole('link', { name: 'Gallery' })).not.toBeInTheDocument();
  });

  it('lead back to the home page sections from another page', () => {
    render(<FacultyPage content={withPages({ faculty })} />);

    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(within(nav).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/#contact');
    expect(within(nav).getByRole('link', { name: 'Faculty' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: `${defaultSiteContent.brand.name} home` })).toHaveAttribute('href', '/');
    expect(within(screen.getByRole('navigation', { name: 'Explore' })).getByRole('link', { name: 'Courses' })).toHaveAttribute(
      'href',
      '/#programmes',
    );
  });
});
