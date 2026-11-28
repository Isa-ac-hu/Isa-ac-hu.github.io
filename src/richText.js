import { safeLink } from './bucketShared.js';

export function inline(target, source) {
  let end = 0;
  for (const match of source.matchAll(
    /\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|~~([^~\n]+)~~|\n/g,
  )) {
    target.append(source.slice(end, match.index));
    const href = match[2] && safeLink(match[2]);
    const tag = href
      ? 'a'
      : match[3]
        ? 'strong'
        : match[4]
          ? 'em'
          : match[5]
            ? 'del'
            : match[0] === '\n'
              ? 'br'
              : '';
    if (tag) {
      const item = document.createElement(tag);
      if (href) item.href = href;
      item.textContent = match[1] || match[3] || match[4] || match[5] || '';
      target.append(item);
    } else target.append(match[0]);
    end = match.index + match[0].length;
  }
  target.append(source.slice(end));
}

const bullet = /^( *)([-*]|\d+\.)\s+(.+)$/;

export function richText(target, source, listClass = '') {
  const lines = source.trim().split(/\r?\n/);
  let index = 0;
  function list(depth, ordered) {
    const group = document.createElement(ordered ? 'ol' : 'ul');
    group.className = listClass;
    while (index < lines.length) {
      const row = bullet.exec(lines[index]);
      if (!row || row[1].length !== depth || /^\d/.test(row[2]) !== ordered)
        break;
      const item = document.createElement('li');
      inline(item, row[3]);
      index++;
      let next;
      while (
        (next = bullet.exec(lines[index] ?? '')) &&
        next[1].length > depth
      ) {
        item.append(list(next[1].length, /^\d/.test(next[2])));
      }
      group.append(item);
    }
    return group;
  }
  while (index < lines.length) {
    if (!lines[index].trim()) {
      index++;
      continue;
    }
    const row = bullet.exec(lines[index]);
    if (row) {
      target.append(list(row[1].length, /^\d/.test(row[2])));
      continue;
    }
    const parts = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !bullet.test(lines[index])
    ) {
      parts.push(lines[index++]);
    }
    const paragraph = document.createElement('p');
    inline(paragraph, parts.join('\n'));
    target.append(paragraph);
  }
}
