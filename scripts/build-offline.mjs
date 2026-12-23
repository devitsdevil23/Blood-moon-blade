// Bundles the built Vite dist/ output into ONE 100% self-contained offline HTML file
// inside public/blood-moon-blade.html (zero external CDN links, zero external files).

import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const outFile = path.resolve('public/blood-moon-blade.html');

if (!fs.existsSync(distDir)) {
  console.error('dist/ not found. Run npm run build first.');
  process.exit(1);
}

let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// Inline stylesheets
html = html.replace(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g, (_m, href) => {
  const rel = href.replace(/^\//, '');
  const full = path.join(distDir, rel);
  if (fs.existsSync(full)) {
    const css = fs.readFileSync(full, 'utf8');
    return `<style>${css}</style>`;
  }
  return '';
});

// Inline module scripts
html = html.replace(/<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*><\/script>/g, (_m, src) => {
  const rel = src.replace(/^\//, '');
  const full = path.join(distDir, rel);
  if (fs.existsSync(full)) {
    const js = fs.readFileSync(full, 'utf8').replace(/<\/script>/gi, '<\\/script>');
    return `<script type="module">${js}</script>`;
  }
  return '';
});

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, html, 'utf8');
const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Bundled single-file offline HTML: ${outFile} (${kb} KB)`);
