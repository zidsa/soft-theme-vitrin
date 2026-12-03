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

// INCIDENT-15900: no page draws a jQuery UI widget at load, so its CSS must not block the first paint.
{
  const layout = fs.readFileSync(path.join(root, 'layout.jinja'), 'utf8');
  assert.match(layout, /jquery-ui\.min\.css/, 'jQuery UI CSS must still load, deferred');
  for (const tag of layout.match(/<link\b[^>]*jquery-ui[^>]*>/g) || []) assert.match(tag, /media="print" onload="this\.media='all'"/, tag);
  assert.doesNotMatch(layout, /jquery-ui\.(structure|theme)\.min\.css/, 'jquery-ui.min.css already holds structure and theme');
  const cards = fs.readFileSync(path.join(root, 'sections/cards-slider-section.jinja'), 'utf8');
  assert.match(cards, /\{% if key == 0 %\}\s*fetchpriority="high"\s*\{% elif key is ge\(2\) %\}\s*loading="lazy"/, 'the first two cards show on a phone, so they load eagerly');
  const card = fs.readFileSync(path.join(root, 'components/product-card.jinja'), 'utf8');
  assert.match(card, /\{% if index is ge\(4\) %\}loading="lazy"\{% endif %\}/, 'product cards past the first row load lazily');
}

// Removing the last cart item must refresh the header badge, not only show the empty state.
{
  const vm = require('node:vm');
  const src = fs.readFileSync(path.join(root, 'templates/cart.jinja'), 'utf8');
  const start = src.indexOf('function cartProductsHtmlChanged(');
  let depth = 0, end = src.indexOf('{', start);
  for (; end < src.length; end++) { if (src[end] === '{') depth++; else if (src[end] === '}' && --depth === 0) break; }
  const badgeCalls = [];
  const jq = () => ({ addClass() { return this; }, removeClass() { return this; }, text() { return this; }, html() { return this; }, css() { return this; } });
  const ctx = { $: jq, setCartTotalAndBadge: (c) => badgeCalls.push(c), addDeleteProgressImage() {}, sanitizeRenderedUrls() {}, document: { querySelector: () => ({ replaceChildren() {}, appendChild() {} }) } };
  const body = src.slice(start, end + 1).replace(/\{%.*?%\}true\{%.*?%\}false\{%.*?%\}/g, 'false').replace(/\{%.*?%\}/g, '').replace(/\{\{.*?\}\}/g, '""');
  vm.runInNewContext(body + '; cartProductsHtmlChanged("", { products_count: 0, cart_items_quantity: 0, products: [] });', ctx);
  assert.equal(badgeCalls.length, 1, 'empty cart must refresh the header badge');
  assert.equal(badgeCalls[0].cart_items_quantity, 0);
}

console.log('security regressions: ok');
