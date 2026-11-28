import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { photoEntries } from './src/atlasRecords.js';
import { mediaPattern, mediaReferences } from './src/content/schema.js';

export const readPublished = (root, path) =>
  readFile(resolve(root, path), 'utf8').then(JSON.parse);

export function publicationFiles(atlas, portfolio, goals) {
  const files = new Set();
  const shared = new Set();
  function add(path) {
    if (!path || /^https?:\/\//i.test(path)) return;
    if (mediaPattern.test(path)) {
      shared.add(mediaPattern.exec(path)[1]);
      return;
    }
    if (
      !/^(?:images|gifs|PDF|resumes)\//.test(path) ||
      /[\\:#?\x00-\x1f]/.test(path) ||
      path.split('/').some((part) => !part || part === '.' || part === '..')
    )
      throw new Error('Invalid published asset path: ' + path);
    files.add(path);
  }
  for (const place of atlas) {
    for (const { file } of photoEntries(place)) if (file) add('images/' + file);
  }
  for (const file of mediaReferences(portfolio)) add(file);
  add(portfolio.site.resume);
  for (const record of [
    ...portfolio.education,
    ...portfolio.experience,
    ...portfolio.projects,
  ]) {
    add(record.primary);
    for (const { url } of record.links) add(url);
  }
  for (const goal of goals)
    for (const item of goal.media) {
      if (item.kind === 'atlas') add('images/' + item.file);
      else {
        for (const file of [item.file, item.poster].filter(Boolean)) {
          if (!mediaPattern.test('studio/' + file))
            throw new Error('Invalid published upload path');
          add('studio/' + file);
        }
      }
    }
  return { files, shared };
}
