// Builds the static site into ./dist:
//   - copies ./site
//   - copies the EmbedPDF viewer and its PDFium WebAssembly engine into dist/vendor/embedpdf
//   - copies the fallback fonts into dist/vendor/fonts and writes a manifest for them
//   - copies the third-party licence files into dist/vendor/licenses
//
// Set FONT_FALLBACK=latin to ship only Latin/Greek/Cyrillic fallback fonts (about 12 MB
// instead of about 150 MB), or FONT_FALLBACK=off to ship none.

import { cp, mkdir, readdir, rm, writeFile, copyFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const pkgDir = (name) => {
  const dir = join(root, 'node_modules', ...name.split('/'));
  if (!existsSync(join(dir, 'package.json'))) throw new Error(`${name} is not installed. Run "npm ci" first.`);
  return dir;
};

// Charset numbers are PDFium's FontCharset values.
const FONT_SETS = [
  { pkg: '@embedpdf/fonts-latin', dir: 'latin', charsets: [204, 161, 163], group: 'latin' }, // Cyrillic, Greek, Vietnamese
  { pkg: '@embedpdf/fonts-jp', dir: 'jp', charsets: [128], group: 'cjk' },                  // Japanese
  { pkg: '@embedpdf/fonts-kr', dir: 'kr', charsets: [129], group: 'cjk' },                  // Korean
  { pkg: '@embedpdf/fonts-sc', dir: 'sc', charsets: [134], group: 'cjk' },                  // Simplified Chinese
  { pkg: '@embedpdf/fonts-tc', dir: 'tc', charsets: [136], group: 'cjk' },                  // Traditional Chinese
  { pkg: '@embedpdf/fonts-arabic', dir: 'arabic', charsets: [178], group: 'rtl' },
  { pkg: '@embedpdf/fonts-hebrew', dir: 'hebrew', charsets: [177], group: 'rtl' },
];

const fontMode = (process.env.FONT_FALLBACK || 'all').toLowerCase();

async function main() {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });

  // 1. Site files
  await cp(join(root, 'site'), out, { recursive: true });

  // 2. Viewer runtime: only the JavaScript chunks and the WebAssembly engine.
  const snippetDist = join(pkgDir('@embedpdf/snippet'), 'dist');
  const vendorViewer = join(out, 'vendor', 'embedpdf');
  await mkdir(vendorViewer, { recursive: true });
  for (const file of await readdir(snippetDist)) {
    if (/\.(js|wasm)$/.test(file)) await copyFile(join(snippetDist, file), join(vendorViewer, file));
  }
  if (!existsSync(join(vendorViewer, 'pdfium.wasm'))) {
    throw new Error('pdfium.wasm was not found in @embedpdf/snippet/dist');
  }

  // 3. Fallback fonts
  const charsets = {};
  if (fontMode !== 'off') {
    for (const set of FONT_SETS) {
      if (fontMode === 'latin' && set.group !== 'latin') continue;
      const dir = pkgDir(set.pkg);
      const { fonts } = await import(pathToFileURL(join(dir, 'dist', 'index.js')).href);
      await cp(join(dir, 'fonts'), join(out, 'vendor', 'fonts', set.dir), { recursive: true });
      const files = fonts.map(({ file, weight, italic }) => ({ file, weight, italic: Boolean(italic) }));
      for (const cs of set.charsets) charsets[cs] = { dir: set.dir, files };
    }
    await writeFile(join(out, 'vendor', 'fonts', 'fonts.json'), JSON.stringify({ charsets }, null, 2));
  }

  // 4. Licences for everything shipped
  const licences = join(out, 'vendor', 'licenses');
  await mkdir(licences, { recursive: true });
  await copyFile(join(pkgDir('@embedpdf/core'), 'LICENSE'), join(licences, 'embedpdf-LICENSE.txt'));
  await copyFile(join(pkgDir('@embedpdf/pdfium'), 'LICENSE.pdfium'), join(licences, 'pdfium-LICENSE.txt'));
  if (fontMode !== 'off') {
    await copyFile(join(pkgDir('@embedpdf/fonts-latin'), 'LICENSE'), join(licences, 'noto-fonts-OFL.txt'));
  }
  await copyFile(join(root, 'THIRD-PARTY-NOTICES.md'), join(licences, 'THIRD-PARTY-NOTICES.md'));

  // 5. GitHub Pages: serve files as-is
  await writeFile(join(out, '.nojekyll'), '');

  const size = await dirSize(out);
  console.log(`Built dist/ (${(size / 1e6).toFixed(1)} MB, fallback fonts: ${fontMode})`);
}

async function dirSize(dir) {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    total += entry.isDirectory() ? await dirSize(p) : (await stat(p)).size;
  }
  return total;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
