import { readPublished, publicationFiles } from './publication-files.js';

export function siteAssetPublication(loadAtlas) {
  const virtual = '\0virtual:site-assets';
  let root;
  let build;
  return {
    name: 'site-asset-publication',
    configResolved(config) {
      root = config.root;
      build = config.command === 'build';
    },
    resolveId(id) {
      if (id === 'virtual:site-assets') return virtual;
    },
    async load(id) {
      if (id !== virtual) return;
      if (!build)
        return "export default import.meta.glob(['/src/assets/{images,PDF,resumes}/**/*', '/src/assets/gifs/*.gif', '/src/assets/gifs/*/frame_000.png'], { eager: true, import: 'default', query: '?url' })";
      const [atlas, portfolio, goals] = await Promise.all([
        loadAtlas(root),
        readPublished(root, 'src/content/published.json'),
        readPublished(root, 'src/bucketPublished.json'),
      ]);
      const { files } = publicationFiles(atlas, portfolio, goals);
      const paths = [...files].map((path) => '/src/assets/' + path);
      return (
        paths
          .map(
            (path, i) =>
              'import m' + i + ' from ' + JSON.stringify(path + '?url') + ';',
          )
          .join('\n') +
        '\nexport default {' +
        paths.map((path, i) => JSON.stringify(path) + ':m' + i).join(',') +
        '};'
      );
    },
  };
}
