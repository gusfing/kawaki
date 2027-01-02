// The floor is reviewed source, never regenerated from a build being checked.
// Add new routes and [published timestamp, visible day] entries to the ledger
// when promoting them. Retire protected pages only via a reviewed migration.
const fs = require('node:fs');
const path = require('node:path');
const ledger = require('../data/published-floor.json');
const origin = 'https://kawaki.co.in';

function validate(read) {
  const locations = new Set(Array.from(read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g), m => m[1]));
  const journal = read('blog.html');
  const urls = Object.entries(ledger);
  const posts = urls.filter(([route]) => route.startsWith('/blog/'));
  if (urls.length < 310 || posts.length < 79) throw Error('Incomplete publication ledger');
  const errors = [];
  for (const [route, publication] of urls) {
    const url = origin + route;
    if (!locations.has(url)) errors.push('Missing sitemap URL: ' + route);
    const page = read((route === '/' ? 'index' : route.slice(1)) + '.html');
    if (!page.includes('rel="canonical" href="' + url + '"')) errors.push('Canonical mismatch: ' + route);
    if (!route.startsWith('/blog/')) continue;
    if (!journal.includes('href="' + route + '"')) errors.push('Missing blog link: ' + route);
    const dates = Array.from(page.matchAll(/"datePublished"\s*:\s*"([^"]+)"/g), m => m[1]);
    const day = page.match(/<time datetime="([^"]+)"/)?.[1];
    if (!publication || dates.length !== 1 || dates[0] !== publication[0] || day !== publication[1]) {
      errors.push('Publication date changed: ' + route);
    }
  }
  if (errors.length) throw Error(errors.join('\n'));
  return 'Publication floor verified: ' + urls.length + ' routes, ' + posts.length + ' article dates.';
}

if (require.main === module) {
  console.log(validate(file => fs.readFileSync(path.join(__dirname, '../public', file), 'utf8')));
}
module.exports = validate;
