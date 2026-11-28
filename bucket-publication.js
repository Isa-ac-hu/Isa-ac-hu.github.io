import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mediaPattern, mediaReferences } from './src/content/schema.js';

const id = '\0virtual:bucket-published';
const allowed = /^[a-f0-9-]{36}(?:-still)?\.webp$/;

export function bucketPublication() {
  let root;
  const manifest = () => resolve(root, 'src/bucketPublished.json');
  const read = async () => JSON.parse(await readFile(manifest(), 'utf8'));
  function mediaFiles(rows) {
    const files = new Set();
    for (const row of rows) {
      for (const item of row.media) {
        if (item.kind !== 'upload') continue;
        for (const file of [item.file, item.poster].filter(Boolean)) {
          if (!allowed.test(file))
            throw new Error('Invalid published bucket media filename');
          files.add(file);
        }
      }
    }
    return files;
  }
  return {
    name: 'bucket-publication',
    configResolved(config) {
      root = config.root;
    },
    resolveId(source) {
      if (source === 'virtual:bucket-published') return id;
    },
    async load(source) {
      if (source !== id) return;
      this.addWatchFile(manifest());
      const rows = await read();
      const files = [...mediaFiles(rows)];
      return (
        files
          .map(
            (name, i) =>
              `import media${i} from "/src/bucket-media/${name}?url";`,
          )
          .join('\n') +
        '\nexport const media = {' +
        files.map((file, i) => `${JSON.stringify(file)}: media${i}`).join(',') +
        '};' +
        '\nexport default ' +
        JSON.stringify(rows) +
        ';'
      );
    },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        try {
          const path = decodeURIComponent(
            (request.url ?? '').split('?')[0],
          ).replaceAll('\\', '/');
          const mediaPath = /(?:^|\/)src\/bucket-media\/(.*)$/i.exec(path);
          const studio =
            mediaPath &&
            (await readFile(
              resolve(root, 'src/content/published.json'),
              'utf8',
            ).then(JSON.parse, (error) => {
              if (error.code !== 'ENOENT') throw error;
              return null;
            }));
          if (
            mediaPath &&
            !mediaFiles(await read()).has(mediaPath[1]) &&
            !(studio ? mediaReferences(studio) : [])
              .filter((ref) => mediaPattern.test(ref))
              .includes('studio/' + mediaPath[1])
          ) {
            response.statusCode = 404;
            return response.end('Media unavailable');
          }
          next();
        } catch (error) {
          next(error);
        }
      });
    },
    handleHotUpdate({ file, server }) {
      if (resolve(file) !== manifest()) return;
      const module = server.moduleGraph.getModuleById(id);
      if (module) server.moduleGraph.invalidateModule(module);
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}
