const assert = require('node:assert/strict');
const { getSafeNavigationUrl, isAllowedUrl } = require('../assets/theme-security.js');

const origin = 'https://store.test';

for (const value of [
  'https://attacker.test/collect',
  'https://example.net',
  '//attacker.test/collect',
  'https://store.test@attacker.test/',
  'https://attacker.test\\@store.test/',
  'javascript:alert(1)',
  'data:text/html,<script>alert(1)</script>',
  '',
]) {
  assert.equal(getSafeNavigationUrl(value, origin, true), null, `must reject ${value}`);
}

assert.equal(getSafeNavigationUrl('/account', origin, true), `${origin}/account`);
assert.equal(getSafeNavigationUrl('https://store.test/cart', origin, true), `${origin}/cart`);

assert.equal(getSafeNavigationUrl('https://cdn.zid.store/x.png', origin, false), 'https://cdn.zid.store/x.png');

assert.equal(isAllowedUrl('mailto:a@b.c', origin, ['http:', 'https:']), false);
assert.equal(isAllowedUrl('mailto:a@b.c', origin, ['http:', 'https:', 'mailto:', 'tel:']), true);
assert.equal(isAllowedUrl('tel:+966500000000', origin, ['http:', 'https:', 'mailto:', 'tel:']), true);

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const templates = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.jinja') && !f.includes('node_modules'));
for (const file of templates) {
  // vitrin's SessionContext.currency is a string code ('SAR'), so `.code` renders undefined.
  assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /session\.currency\.code/, file);
  // vitrin's url_for returns a URL object; `| tojson` dumps it as {"_url": ...}, so location.href becomes [object Object] (INCIDENT-15797).
  assert.doesNotMatch(fs.readFileSync(path.join(root, file), 'utf8'), /url_for\([^)]*\)\s*\|\s*tojson/, file);
}

for (const file of templates) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  for (const tag of html.match(/<img\b[^>]*>/g) || []) assert.match(tag, /(?:^|\s)alt\s*=/, `${file}: ${tag.replace(/\s+/g, ' ')}`);
}

// INQUIRY-988: the first product image is the page's largest paint; it must load first.
{
  const product = fs.readFileSync(path.join(root, 'templates/product.jinja'), 'utf8');
  assert.match(product, /<img src="\{\{ image\.image\.large \}\}"[^>]*\{% if loop\.first %\}fetchpriority="high"\{% endif %\}/, 'first gallery image needs fetchpriority=high');
  assert.match(product, /<link rel="preload" as="image"[^>]*fetchpriority="high"/, 'product page must preload the first gallery image');
}

console.log('security regressions: ok');
