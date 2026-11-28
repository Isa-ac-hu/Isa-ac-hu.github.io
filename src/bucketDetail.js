import { safeLink, statuses } from './bucketShared.js';

export function node(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

export function control(label) {
  const button = node('button', label);
  button.type = 'button';
  return button;
}

export function statusLabel(status) {
  const label = node('span', status, 'bucket-status');
  label.dataset.status = statuses.indexOf(status);
  return label;
}

function reference(label, href, external = false) {
  const link = node('a', label);
  link.href = href;
  if (external) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  return link;
}

function notes(container, value) {
  for (const paragraph of value
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean)) {
    const text = node('p', '', 'bucket-prose');
    let end = 0;
    for (const match of paragraph.matchAll(
      /\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/g,
    )) {
      text.append(paragraph.slice(end, match.index));
      const href = match[2] && safeLink(match[2]);
      text.append(
        href
          ? reference(match[1], href, true)
          : match[3]
            ? node('strong', match[3])
            : match[4]
              ? node('em', match[4])
              : match[0],
      );
      end = match.index + match[0].length;
    }
    text.append(paragraph.slice(end));
    container.append(text);
  }
}

function gallery(goal, mediaUrl) {
  const figure = node('figure', '', 'bucket-gallery');
  const image = node('img');
  image.decoding = 'async';
  const caption = node('figcaption');
  const playback = control('Play animation');
  const counter = node('span');
  counter.setAttribute('aria-live', 'polite');
  const message = node('p', 'Image unavailable', 'bucket-media-error');
  const previous = control('Previous');
  const next = control('Next');
  const controls = node('div', '', 'bucket-controls');
  controls.append(previous, counter, next, playback);
  figure.append(image, message, caption, controls);
  let index = 0;
  let playing = false;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function draw() {
    const entry = goal.media[index];
    const url = mediaUrl(entry, !playing && !!entry.poster);
    image.hidden = !url;
    message.hidden = !!url;
    image.alt = entry.alt || '';
    if (url && image.getAttribute('src') !== url) image.src = url;
    caption.textContent = entry.caption;
    caption.hidden = !entry.caption;
    counter.textContent =
      goal.media.length > 1 ? `${index + 1} / ${goal.media.length}` : '';
    previous.hidden = next.hidden = goal.media.length < 2;
    playback.hidden = !entry.poster;
    playback.textContent = playing ? 'Stop animation' : 'Play animation';
    playback.setAttribute('aria-pressed', playing);
    controls.hidden = previous.hidden && playback.hidden;
  }
  image.addEventListener('error', () => {
    image.hidden = true;
    message.hidden = false;
  });
  for (const [button, delta] of [
    [previous, -1],
    [next, 1],
  ]) {
    button.addEventListener('click', () => {
      index = (goal.media.length + index + delta) % goal.media.length;
      playing = false;
      draw();
    });
  }
  playback.addEventListener('click', () => {
    playing = !playing;
    draw();
  });
  const stopMotion = (event) => {
    if (event.matches && playing) {
      playing = false;
      draw();
    }
  };
  motion.addEventListener('change', stopMotion);
  draw();
  return {
    figure,
    dispose: () => motion.removeEventListener('change', stopMotion),
  };
}

const cleanup = new WeakMap();
export function renderBucketDetail(container, goal, mediaUrl) {
  cleanup.get(container)?.();
  cleanup.delete(container);
  container.replaceChildren();
  if (!goal) {
    container.append(
      node('p', 'Select a goal to read its notes.', 'bucket-empty'),
    );
    return;
  }
  const copy = node('div', '', 'bucket-copy');
  const header = node('header');
  if (goal.category) header.append(node('p', goal.category, 'eyebrow'));
  header.append(node('h3', goal.title), statusLabel(goal.status));
  if (goal.completed) {
    const date = node('time', goal.completed);
    date.dateTime = goal.completed;
    const label = node('p', 'Completed ', 'bucket-date');
    label.append(date);
    header.append(label);
  }
  container.append(copy);
  copy.append(header);
  if (goal.media.length) {
    const { figure, dispose } = gallery(goal, mediaUrl);
    copy.append(figure);
    cleanup.set(container, dispose);
  }
  notes(copy, goal.description);
  notes(copy, goal.notes);
  if (goal.milestones.length) {
    const list = node('ul');
    for (const { label, target, current, done } of goal.milestones) {
      const info = [
        current !== null && `Current ${current.toLocaleString()}`,
        target !== null && `Target ${target.toLocaleString()}`,
        done && 'Complete',
      ].filter(Boolean);
      list.append(node('li', [label, ...info].join(' · ')));
    }
    copy.append(node('h4', 'Milestones'), list);
  }
  if (goal.links.length || goal.atlas.length) {
    const list = node('ul');
    for (const { label, url } of goal.links) {
      const href = safeLink(url);
      if (href) {
        const item = node('li');
        item.append(reference(label, href, true));
        list.append(item);
      }
    }
    for (const { label, kind, value } of goal.atlas) {
      const item = node('li');
      item.append(
        reference(
          label + ' ↗',
          '#atlas?' + new URLSearchParams({ [kind]: value }),
        ),
      );
      list.append(item);
    }
    copy.append(node('h4', 'References'), list);
  }
}
