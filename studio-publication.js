import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mediaPattern, mediaReferences } from './src/content/schema.js';

const virtual = '\0virtual:studio-media';
const html = (value) =>
  value.replace(
    /[&<>"']/g,
    (letter) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        letter
      ],
  );

export function studioPublication() {
  let root;
  const manifest = () => resolve(root, 'src/content/published.json');
  const content = async () => JSON.parse(await readFile(manifest(), 'utf8'));
  const media = async () =>
    new Set(
      mediaReferences(await content()).filter((file) =>
        mediaPattern.test(file),
      ),
    );
  return {
    name: 'studio-publication',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (id === 'virtual:studio-media') return virtual;
    },
    async load(id) {
      if (id !== virtual) return;
      this.addWatchFile(manifest());
      const refs = [...(await media())];
      return (
        refs
          .map(
            (ref, i) =>
              `import m${i} from "/src/bucket-media/${mediaPattern.exec(ref)[1]}?url";`,
          )
          .join('\n') +
        '\nexport default {' +
        refs.map((ref, i) => JSON.stringify(ref) + ':m' + i).join(',') +
        '};'
      );
    },
    async transformIndexHtml(markup) {
      const { site } = await content();
      return markup
        .replace(
          '<title></title>',
          () => '<title>' + html(site.title) + '</title>',
        )
        .replace(
          'name="description" content=""',
          () => 'name="description" content="' + html(site.description) + '"',
        );
    },
    handleHotUpdate({ file, server }) {
      if (resolve(file) !== manifest()) return;
      const module = server.moduleGraph.getModuleById(virtual);
      if (module) server.moduleGraph.invalidateModule(module);
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}
