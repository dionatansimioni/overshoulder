// Confere o site compilado (dist/): todo link, arquivo e âncora que aponta para o próprio site precisa
// existir. Pega, por exemplo, um "base" que não bate com o endereço onde o GitHub Pages publica.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import config from '../astro.config.mjs';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const origin = new URL(config.site).origin;

const pages = new Map(
  fs
    .readdirSync(dist, { recursive: true })
    .filter((f) => f.endsWith('.html'))
    .map((f) => [f, fs.readFileSync(path.join(dist, f), 'utf8').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/g, '$1')]),
);
const ids = new Map([...pages].map(([f, html]) => [f, new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]))]));

const broken = new Set();
let checked = 0;
for (const [file, html] of pages) {
  const pageUrl = new URL(file.replace(/index\.html$/, ''), `${origin}/`);
  for (const [tag] of html.matchAll(/<[a-z][^>]*>/gi)) {
    // O endereço canônico da página 404 (/404/) não é um arquivo, e ninguém navega até ele
    if (file === '404.html' && /rel="canonical"|hreflang=|property="og:url"/.test(tag)) continue;
    for (const [, value] of tag.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      const url = new URL(value.replaceAll('&amp;', '&'), pageUrl);
      if (url.origin !== origin) continue;
      checked++;
      let target = decodeURIComponent(url.pathname).slice(1);
      if (target === '' || target.endsWith('/')) target += 'index.html';
      const exists = fs.statSync(path.join(dist, target), { throwIfNoEntry: false })?.isFile();
      const anchor = decodeURIComponent(url.hash.slice(1));
      if (!exists || (anchor && ids.has(target) && !ids.get(target).has(anchor))) broken.add(`${file}: ${value}`);
    }
  }
}

// O link de afiliado da Hostinger precisa estar nas páginas iniciais e nos guias de instalação
for (const prefix of ['', 'pt-br/']) {
  for (const page of [`${prefix}index.html`, `${prefix}docs/install/index.html`]) {
    if (!pages.get(page)?.includes('href="https://hostinger.com.br/diolinux"')) broken.add(`${page}: sem o link de afiliado`);
  }
}

if (!checked) broken.add('nenhum link interno encontrado em dist/');
if (broken.size) {
  console.error(`links quebrados (${broken.size}):\n  ${[...broken].join('\n  ')}`);
  process.exit(1);
}
console.log(`${checked} links internos conferidos em ${pages.size} páginas`);
