'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../docs');
const html = route => fs.readFileSync(path.join(root, route, route.endsWith('.html') ? '' : 'index.html'), 'utf8');
const home = html('');
const scenes = ['bowl-lab/union.html', 'lake/', 'rock/', 'valley/'];
const earlierBowls = ['bowl-lab/direct.html', 'bowl/'];

test('The gallery opens each experiment and each experiment links back', () => {
  for (const scene of scenes)
    assert.ok(home.includes('class="scene" href="' + scene), scene);
  for (const scene of [...scenes, 'bowl/']) {
    assert.match(html(scene), /<a [^>]*href="\.\.\/"/);
    assert.match(html(scene), /<canvas\b/);
  }
  for (const preset of ['left', 'reverse', 'light'])
    assert.ok(html('bowl').includes("'#" + preset + "'"));
  const walk = fs.readFileSync(path.join(root, 'lake/walk.js'), 'utf8');
  for (const [, preset] of home.matchAll(/href="lake\/[^"#]*#(\w+)"/g))
    assert.ok(walk.includes("'" + preset + "'"), preset);
});

test('The gallery and README feature the 10-ball bowl and keep both earlier versions accessible', () => {
  const latest = 'bowl-lab/union.html?view=bowl';
  const card = home.split('<article>').find(part => part.includes('class="scene" href="' + latest + '"'));
  assert.ok(card, latest);
  assert.ok(card.includes('src="previews/bowl-03b.webp"'));
  const readme = fs.readFileSync(path.join(root, '../README.md'), 'utf8');
  assert.ok(readme.includes('(docs/previews/bowl-03b.webp)](https://yo4e.github.io/PetiteTomatoes/' + latest + ')'));
  for (const path of earlierBowls) assert.ok(card.includes('href="' + path + '"'), path);
});

test('All site routes and local resources resolve under the Pages project path', () => {
  const base = new URL('https://yo4e.github.io/PetiteTomatoes/');
  for (const dir of ['', ...scenes, ...earlierBowls]) {
    const page = new URL(dir, base);
    for (const [, link] of html(dir).matchAll(/\b(?:src|href)="([^"]+)"/g)) {
      const url = new URL(link, page);
      if (url.origin !== base.origin) continue;
      assert.ok(url.pathname.startsWith(base.pathname), url.href);
      const file = path.join(root, url.pathname.slice(base.pathname.length),
        url.pathname.endsWith('/') ? 'index.html' : '');
      assert.ok(fs.statSync(file).isFile(), file);
    }
  }
});

test('Gallery loads only four small previews and no demo code', t => {
  assert.doesNotMatch(home, /<(?:script|canvas|iframe|audio|video)\b|\b(?:url|fetch)\s*\(|rel="(?:preload|prefetch|stylesheet)"/i);
  const previews = [...home.matchAll(/<img\s+src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(previews.sort(), ['previews/bowl-03b.webp','previews/grove.webp','previews/rock.webp','previews/valley.webp']);
  let bytes = Buffer.byteLength(home);
  for (const name of previews) {
    const image = fs.readFileSync(path.join(root, name));
    assert.equal(image.toString('ascii', 8, 12), 'WEBP');
    bytes += image.length;
  }
  t.diagnostic('Gallery before HTTP compression: ' + bytes + ' B');
  assert.ok(bytes < 200000, bytes + ' bytes');
});
