import goals, { media } from 'virtual:bucket-published';
import { asset } from './siteAssets.js';
import { orderGoals, statuses } from './bucketShared.js';
import {
  control,
  node,
  renderBucketDetail,
  statusLabel,
} from './bucketDetail.js';
import './bucket.css';

export function mountBucket(section) {
  const list = section.querySelector('.bucket-list');
  const details = section.querySelector('.bucket-detail');
  const dialog = section.querySelector('dialog');
  const mobile = matchMedia('(max-width: 850px)');
  const mobileDetails = dialog.querySelector('.bucket-detail');
  const options = new Map();
  const resolveMedia = (item, poster) =>
    item.kind === 'atlas'
      ? asset('images/' + item.file)
      : media[poster ? item.poster : item.file];
  const sorted = orderGoals(goals);
  let selected;

  function select(goal, open = true) {
    selected = goal;
    for (const [item, button] of options) {
      button.setAttribute('aria-pressed', item === goal);
      button.tabIndex = item === goal ? 0 : -1;
    }
    if (mobile.matches && open) {
      renderBucketDetail(details);
      renderBucketDetail(mobileDetails, goal, resolveMedia);
      if (!dialog.open) dialog.showModal();
    } else if (!mobile.matches) {
      renderBucketDetail(details, goal, resolveMedia);
      details.scrollTop = 0;
    }
  }

  for (const status of statuses) {
    const group = sorted.filter((goal) => goal.status === status);
    if (!group.length) continue;
    const container = node('section', '', 'bucket-group');
    container.append(node('h3', status, 'eyebrow'));
    for (const goal of group) {
      const button = control('');
      button.className = 'bucket-option';
      button.append(
        node('span', goal.title, 'bucket-title'),
        statusLabel(goal.status),
      );
      button.addEventListener('click', () => select(goal));
      container.append(button);
      options.set(goal, button);
    }
    list.append(container);
  }

  if (!sorted.length) {
    list.closest('.bucket-layout').hidden = true;
    section.querySelector('.bucket-empty').hidden = false;
    return;
  }
  select(sorted[0], false);
  list.addEventListener('keydown', (event) => {
    const buttons = [...options.values()];
    const current = buttons.indexOf(event.target);
    if (current < 0) return;
    const target = {
      ArrowDown: Math.min(current + 1, buttons.length - 1),
      ArrowUp: Math.max(current - 1, 0),
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    buttons[current].tabIndex = -1;
    buttons[target].tabIndex = 0;
    buttons[target].focus();
  });
  dialog
    .querySelector('button')
    .addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    renderBucketDetail(mobileDetails);
    if (mobile.matches) options.get(selected)?.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('a[href^="#atlas?"]')) dialog.close();
  });
  mobile.addEventListener('change', () => {
    if (dialog.open) dialog.close();
    renderBucketDetail(details);
    select(selected, false);
  });
}
