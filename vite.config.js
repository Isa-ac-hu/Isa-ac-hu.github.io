import { defineConfig } from 'vite';
import { readPublished } from './publication-files.js';
import { siteAssetPublication } from './site-asset-publication.js';
import { bucketPublication } from './bucket-publication.js';
import { studioPublication } from './studio-publication.js';

const atlasFile = 'src/atlasPublished.json';
const loadAtlas = (root) => readPublished(root, atlasFile);
const atlasId = '\0virtual:atlas-records';
function publicAtlas() {
  let root;
  return {
    name: 'published-atlas',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (id === 'virtual:atlas-records') return atlasId;
    },
    async load(id) {
      if (id === atlasId)
        return 'export default ' + JSON.stringify(await loadAtlas(root)) + ';';
    },
  };
}

export default defineConfig({
  base: '/',
  plugins: [
    publicAtlas(),
    siteAssetPublication(loadAtlas),
    bucketPublication(),
    studioPublication(),
  ],
});
