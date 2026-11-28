import boundariesUrl from '../assets/Maps/country-boundaries.json?url';
import { asset, element } from '../siteAssets.js';
import records from 'virtual:atlas-records';
import { photoEntries } from '../atlasRecords.js';
import { countryView, loadGeography, world } from './atlasGeography.js';
import { createMap } from './atlasMap.js';

function button(label, className) {
  const node = element('button', className, label);
  node.type = 'button';
  return node;
}

function coordinate(value, positive, negative) {
  return Number.isFinite(value)
    ? `${Math.abs(value)}° ${value < 0 ? negative : positive}`
    : 'Unavailable';
}

function renderPlace(body, place, selectedFile) {
  const photos = photoEntries(place);
  const media = element('figure', 'preview-media');
  const photo = element('img');
  photo.decoding = 'async';
  const fullSize = element('a', 'full-photo');
  const missing = element('div', 'no-photo', 'Photograph unavailable');
  fullSize.append(photo);
  media.append(fullSize, missing);

  const caption = element('figcaption', 'photo-caption');
  const region = element('p', 'eyebrow');
  const description = element('p');
  caption.hidden = true;
  media.append(caption);
  let index = Math.max(
    0,
    photos.findIndex(({ file }) => file === selectedFile),
  );
  const count = element('span', 'photo-count');
  function updatePhoto() {
    const current = photos[index];
    const url = current?.file && asset(`images/${current.file}`);
    missing.hidden = Boolean(url);
    fullSize.hidden = !url;
    caption.textContent = [current?.caption, current?.date]
      .filter(Boolean)
      .join(' · ');
    caption.hidden = !caption.textContent;
    region.textContent = [place.region, current?.area ?? place.area]
      .filter(Boolean)
      .join(' · ');
    description.textContent = current?.description ?? place.desc ?? '';
    description.hidden = !description.textContent;
    if (url) {
      photo.alt = current.alt || place.name;
      photo.classList.toggle(
        'imported-photo',
        Boolean(current.imported ?? current.sha256),
      );
      fullSize.href = url;
      fullSize.setAttribute(
        'aria-label',
        `Open full photograph of ${place.name}`,
      );
      photo.src = url;
    }
    count.textContent = `${index + 1} / ${photos.length}`;
  }
  photo.addEventListener('error', () => {
    fullSize.hidden = true;
    missing.hidden = false;
  });

  if (photos.length > 1) {
    const controls = element('div', 'photo-controls');
    const previous = button('←');
    previous.setAttribute('aria-label', 'Previous photograph');
    const next = button('→');
    next.setAttribute('aria-label', 'Next photograph');
    for (const [control, step] of [
      [previous, -1],
      [next, 1],
    ]) {
      control.addEventListener('click', () => {
        index = (index + step + photos.length) % photos.length;
        updatePhoto();
      });
    }
    controls.append(previous, count, next);
    media.append(controls);
  }
  updatePhoto();

  const copy = element('div', 'preview-copy');
  copy.append(region, element('h3', '', place.name), description);
  if (place.caption || place.date) {
    copy.append(
      element('p', '', [place.caption, place.date].filter(Boolean).join(' · ')),
    );
  }
  const coords = element('dl', 'coordinates');
  coords.append(
    element('dt', '', 'Latitude'),
    element('dd', '', coordinate(place.lat, 'N', 'S')),
    element('dt', '', 'Longitude'),
    element('dd', '', coordinate(place.lng, 'E', 'W')),
  );
  copy.append(coords);
  body.replaceChildren(media, copy);
}

export async function mountAtlas(atlas) {
  const query = (selector) => atlas.querySelector(selector);
  const expanded = query('.atlas-fullscreen');
  const expand = query('.atlas-expand');
  const layout = query('.atlas-layout');
  const footer = query('.atlas-caption');
  expand.addEventListener('click', () => {
    expanded.append(layout, footer);
    expanded.showModal();
  });
  query('.atlas-collapse').addEventListener('click', () => expanded.close());
  expanded.addEventListener('close', () => {
    expanded.before(layout, footer);
    expand.focus({ preventScroll: true });
  });
  const body = query('#preview-body');
  const close = query('#close-preview');
  const index = query('#location-index');
  const countryList = query('.country-list');
  const caption = query('#atlas-count');
  const mapNode = query('.map');
  const compact = matchMedia('(max-width: 850px)');
  let boundaries = [];
  caption.textContent = 'Loading atlas…';
  try {
    const response = await fetch(boundariesUrl);
    if (!response.ok)
      throw new Error(`Country boundaries returned HTTP ${response.status}`);
    boundaries = await response.json();
  } catch (error) {
    console.error('Atlas boundaries could not be loaded', error);
    query('.atlas-source').textContent = 'Map boundaries unavailable';
  }
  const { countries, places } = loadGeography(boundaries, records);
  const destinations = countries
    .filter((country) => country.places.length)
    .sort(
      (a, b) =>
        b.places.length - a.places.length || a.name.localeCompare(b.name),
    );
  const countryButtons = new Map();
  const featuredPlace =
    places.find(({ img }) => img === 'Reynisfjara Beach.jpg') ?? places[0];
  let activePlace;
  let previewOrigin;
  const map = createMap(mapNode, countries, {
    preview(place, activated) {
      showPlace(place);
      if (activated && compact.matches && !expanded.open)
        body.scrollIntoView({ block: 'nearest' });
    },
    cluster: showCluster,
    reset: () => selectCountry(),
  });

  caption.textContent = `${places.length} locations`;
  for (const country of destinations) {
    const control = button('', 'country-option');
    control.setAttribute('aria-pressed', 'false');
    control.append(
      element('span', 'country-name', country.name),
      element(
        'span',
        'country-count',
        `${country.places.length} ${country.places.length === 1 ? 'place' : 'places'}`,
      ),
      element('span', 'country-arrow', '↗'),
    );
    control.lastChild.setAttribute('aria-hidden', 'true');
    control.addEventListener('click', () => selectCountry(country));
    countryButtons.set(country, control);
    countryList.append(control);
  }

  function showPlace(place, selectedFile) {
    if (activePlace === place && !selectedFile) return;
    activePlace = place;
    index.value = String(place.id);
    close.hidden = false;
    renderPlace(body, place, selectedFile);
    body.parentElement.classList.add('has-preview');
    map.highlight(place);
  }

  function clearPreview(returnFocus = false) {
    activePlace = undefined;
    index.value = '';
    close.hidden = true;
    body.replaceChildren(
      element(
        'p',
        'preview-empty',
        'Select a location on the map to open its field notes.',
      ),
    );
    body.parentElement.classList.remove('has-preview');
    map.highlight();
    if (returnFocus) {
      const target = previewOrigin?.isConnected ? previewOrigin : mapNode;
      target.focus({ preventScroll: true });
    }
    previewOrigin = undefined;
  }

  function showCluster(members) {
    activePlace = undefined;
    previewOrigin = document.activeElement;
    index.value = '';
    map.highlight();
    const list = element('div', 'cluster-list');
    for (const place of members.toSorted((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const control = button(place.name);
      control.addEventListener('click', () => {
        showPlace(place);
        map.locate(place);
        close.focus({ preventScroll: true });
      });
      list.append(control);
    }
    body.replaceChildren(
      element('h3', 'cluster-title', `${members.length} nearby locations`),
      list,
    );
    body.parentElement.classList.add('has-preview');
    close.hidden = false;
    list.querySelector('button')?.focus({ preventScroll: true });
    if (compact.matches && !expanded.open)
      body.scrollIntoView({ block: 'nearest' });
  }

  function selectCountry(country, showFeatured = false) {
    const records = country?.places ?? places;
    for (const [item, control] of countryButtons)
      control.setAttribute('aria-pressed', item === country);
    index.replaceChildren(new Option('Choose a location', ''));
    for (const place of records.toSorted((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      index.add(new Option(place.name, place.id));
    }
    map.show(records, country, country ? countryView(country) : world);
    clearPreview();
    const first =
      country?.places[0] ?? (showFeatured ? featuredPlace : undefined);
    if (first) showPlace(first);
  }

  index.addEventListener('change', () => {
    if (!index.value) {
      clearPreview();
      return;
    }
    const place = places[Number(index.value)];
    previewOrigin = index;
    showPlace(place);
    map.locate(place);
  });
  query('#view-world').addEventListener('click', () => selectCountry());
  close.addEventListener('click', () => clearPreview(true));
  atlas.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !expanded.open && !close.hidden) {
      clearPreview(
        body.contains(document.activeElement) ||
          document.activeElement === close,
      );
    }
  });
  selectCountry(undefined, true);
  function followAtlasLink() {
    if (!location.hash.startsWith('#atlas?')) return;
    const target = new URLSearchParams(location.hash.slice(7));
    const photo = target.get('photo');
    const place =
      photo &&
      places.find((item) =>
        photoEntries(item).some(({ file }) => file === photo),
      );
    const country = place
      ? destinations.find((item) => item.places.includes(place))
      : countries.find(({ code }) => code === target.get('country'));
    if (!country && !place) return;
    selectCountry(country);
    if (place) {
      showPlace(place, photo);
      map.locate(place);
    }
    atlas.scrollIntoView();
    if (place && compact.matches) body.scrollIntoView({ block: 'nearest' });
  }
  window.addEventListener('hashchange', followAtlasLink);
  followAtlasLink();
}
