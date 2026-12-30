import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

export const root = fileURLToPath(new URL('../', import.meta.url));
const read = (name) => readFileSync(resolve(root, name), 'utf8');
export function build() {
  const dist = resolve(root, 'dist');
  const pack = JSON.parse(read('package.json'));
  const imports = {};
  for (const [key, file] of Object.entries(pack.imports)) {
    imports[key] = 'data:text/javascript;base64,' + Buffer.from(read(file)).toString('base64');
  }
  const cssPath = 'node_modules/katex/dist/katex.min.css';
  const css = read(cssPath).replace(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g, (_, font) => {
    const src = readFileSync(resolve(root, dirname(cssPath), font)).toString('base64');
    return 'src:url(data:font/woff2;base64,' + src + ') format("woff2")';
  });
  if (css.includes('url(fonts/')) throw Error('KaTeX font bundling failed');
  const values = {
    STYLE: read('src/style.css'),
    MATH_CSS: css,
    KATEX: read('node_modules/katex/dist/katex.min.js'),
    MODULES: JSON.stringify({ imports }),
    EDITOR: read('src/editor.mjs'),
    ICONS: read('src/icons.svg'),
    LICENSE: read('node_modules/katex/LICENSE'),
  };
  const page = read('src/shell.html').replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!Object.hasOwn(values, key)) throw Error('Missing asset ' + key);
    return values[key];
  });
  mkdirSync(dist, { recursive: true });
  const destination = resolve(dist, 'index.html');
  writeFileSync(destination, page);
  return destination;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(build());
