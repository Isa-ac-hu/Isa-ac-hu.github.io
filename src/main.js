import './style.css';
import published from './content/published.json';
import studioMedia from 'virtual:studio-media';
import { asset, element } from './siteAssets.js';
import { mountAtlas } from './components/atlas.js';
import { mountBucket } from './bucket.js';
import { inline, richText } from './richText.js';
import { safeLink } from './bucketShared.js';

const preview = document.querySelector('#studio-preview-data');
const draft = preview ? JSON.parse(preview.textContent) : null;
if (draft)
  document.body.prepend(
    element(
      'p',
      'draft-preview-banner',
      'Studio preview · Saved website draft',
    ),
  );
const { site, homepage, about, education, experience, projects } =
  draft?.content ?? published;
const query = (selector) => document.querySelector(selector);
const localAsset = (file) =>
  draft?.media[file] ?? studioMedia[file] ?? asset(file);
const urlFor = (value) => value && (safeLink(value) || localAsset(value));

function set(selector, value, markup = false) {
  const target = query(selector);
  target.replaceChildren();
  if (markup) inline(target, value);
  else target.textContent = value;
  target.hidden = !value;
}

function prose(parent, value) {
  if (value) richText(parent, value);
}

function link(title, url, className) {
  const anchor = element('a', className, title);
  anchor.href = url;
  return anchor;
}

function links(parent, entries) {
  for (const entry of entries) {
    const url = urlFor(entry.url);
    if (url)
      parent.append(link(entry.label + ' ↗', url, 'text-link editorial-link'));
  }
}

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const stopAnimations = [];

function figure(media, className, buttonLabel = 'Play animation') {
  const source = localAsset(media.file);
  if (!source) return;
  const poster = media.poster && localAsset(media.poster);
  const animated = poster || /\.gif$/i.test(media.file);
  const frame = element('figure', className);
  const img = element('img');
  img.alt = media.alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  if (poster || !animated) img.src = poster || source;
  else img.hidden = true;
  frame.append(img);
  if (animated) {
    const toggle = element('button', 'motion-toggle', buttonLabel);
    toggle.type = 'button';
    function display(playing) {
      img.hidden = !playing && !poster;
      if (playing || poster) img.src = playing ? source : poster;
      else img.removeAttribute('src');
      toggle.textContent = playing
        ? buttonLabel.replace('Play', 'Stop')
        : buttonLabel;
      toggle.setAttribute('aria-pressed', playing);
    }
    toggle.setAttribute('aria-pressed', 'false');
    toggle.addEventListener('click', () =>
      display(toggle.getAttribute('aria-pressed') !== 'true'),
    );
    stopAnimations.push(() => display(false));
    frame.append(toggle);
  }
  if (media.caption) {
    const caption = element('figcaption', 'eyebrow');
    inline(caption, media.caption);
    frame.append(caption);
  }
  return frame;
}

motion.addEventListener('change', ({ matches }) => {
  if (matches) stopAnimations.forEach((stop) => stop());
});

document.title = site.title;
query('meta[name="description"]').content = site.description;
set('#identity-name', site.name);
set('.monogram', site.monogram);
set('#identity-field', site.identity);
set('.publication', site.publication, true);
set('.site-footer h2', site.footer);
set('#email', site.contactLabel);
query('#email').hidden = !site.email || !site.contactLabel;
if (site.email) query('#email').href = 'mailto:' + site.email;
for (const [field, label] of [
  ['github', 'GitHub'],
  ['linkedin', 'LinkedIn'],
  ['instagram', 'Instagram'],
  ['strava', 'Strava'],
  ['resume', 'Résumé'],
]) {
  const url = urlFor(site[field]);
  if (url) query('.socials').append(link(label + ' ↗', url));
}

const labels = {
  '#hero-eyebrow': 'eyebrow',
  '#hero-title': 'title',
  '#atlas-eyebrow': 'atlasEyebrow',
  '#atlas-title': 'atlasTitle',
  '#atlas-intro': 'atlasIntro',
  '#atlas-field-notes': 'fieldNotes',
  '#projects-eyebrow': 'projectsEyebrow',
  '#projects-title': 'projectsTitle',
  '#archive-title': 'archiveTitle',
  '#education-title': 'educationTitle',
  '#experience-title': 'experienceTitle',
  '#bucket-eyebrow': 'bucketEyebrow',
  '#bucket-title': 'bucketTitle',
};
for (const [selector, field] of Object.entries(labels))
  set(selector, homepage[field], true);
prose(query('#hero-intro'), homepage.intro);
prose(query('#projects-intro'), homepage.projectsIntro);
prose(query('#education-intro'), homepage.educationIntro);
prose(query('#experience-intro'), homepage.experienceIntro);
prose(query('#bucket-intro'), homepage.bucketIntro);
set('#about-eyebrow', about.eyebrow);
set('#about-title', about.title, true);
prose(query('#about-copy'), about.biography);
prose(query('#about-copy'), about.interests);
prose(query('#about-copy'), about.hobbies);
prose(query('#skills'), about.skills);
query('.skills').hidden = !about.skills;
const portrait = figure(about.portrait, 'portrait');
if (portrait) query('.portrait').replaceWith(portrait);
else query('.portrait').hidden = true;

const ordered = (entries) =>
  entries.toSorted((a, b) => a.order - b.order || a.id.localeCompare(b.id));
for (const project of ordered(projects)) {
  const article = element('article', project.featured ? 'project' : '');
  const artwork = figure(project.media, 'project-figure', 'Play demo');
  if (artwork) article.append(artwork);
  const heading = element(project.featured ? 'h3' : 'h4');
  const href = urlFor(project.primary);
  heading.append(
    href
      ? link(project.title + (project.featured ? '' : ' ↗'), href)
      : project.title,
  );
  article.append(heading);
  if (project.subtitle)
    article.append(element('p', 'record-subtitle', project.subtitle));
  if (project.date) article.append(element('p', 'record-date', project.date));
  prose(article, project.summary);
  prose(article, project.description);
  if (project.technologies.length)
    article.append(element('p', 'tech-list', project.technologies.join(' · ')));
  if (
    href &&
    project.featured &&
    /^https?:\/\/(?:www\.)?github\.com\//i.test(href)
  )
    article.append(link('View repository ↗', href, 'text-link'));
  links(article, project.links);
  query(project.featured ? '.project-grid' : '.archive-grid').append(article);
}
query('.archive').hidden = !projects.some((project) => !project.featured);

function record(title, subtitle, entry) {
  const article = element('article', 'record');
  const header = element('div', 'record-header');
  const heading = element('h3');
  const website = urlFor(entry.website);
  heading.append(website ? link(title, website) : title);
  const copy = element('div');
  copy.append(heading, element('p', 'record-subtitle', subtitle));
  header.append(
    copy,
    element(
      'p',
      'record-date',
      entry.date || [entry.start, entry.end].filter(Boolean).join(' – '),
    ),
  );
  article.append(header);
  return article;
}
for (const entry of ordered(education)) {
  const article = record(
    entry.institution,
    [entry.program, entry.location].filter(Boolean).join(' · '),
    entry,
  );
  if (entry.activities)
    article.append(element('p', '', `Activities — ${entry.activities}`));
  if (entry.coursework)
    article.append(element('p', '', `Coursework — ${entry.coursework}`));
  prose(article, entry.description);
  const artwork = figure(entry.media, 'record-figure');
  if (artwork) article.append(artwork);
  links(article, entry.links);
  query('#education-records').append(article);
}
for (const entry of ordered(experience)) {
  const article = record(
    entry.company,
    [entry.title, entry.location].filter(Boolean).join(' · '),
    entry,
  );
  prose(article, entry.description);
  richText(article, entry.responsibilities, 'responsibilities');
  links(article, entry.links);
  query('#work-records').append(article);
}

mountAtlas(query('#atlas'));
mountBucket(query('#bucket-list'));
