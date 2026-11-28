import files from 'virtual:site-assets';

export function asset(path) {
  return files[`/src/assets/${path}`];
}

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
