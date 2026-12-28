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

// HubSpot 53193807277: footer badges and payment/shipping logos carry meaning, so they need real alt text.
for (const tag of fs.readFileSync(path.join(root, 'components/footer-store-section.jinja'), 'utf8').match(/<img\b[^>]*>/g)) {
  assert.doesNotMatch(tag, /\balt=""/, `components/footer-store-section.jinja: ${tag.replace(/\s+/g, ' ')}`);
}

// INQUIRY-988: the first product image is the page's largest paint; it must load first.
{
  const product = fs.readFileSync(path.join(root, 'templates/product.jinja'), 'utf8');
  assert.match(product, /<img src="\{\{ image\.image\.large \}\}"[^>]*\{% if loop\.first %\}fetchpriority="high"\{% endif %\}/, 'first gallery image needs fetchpriority=high');
  assert.match(product, /<link rel="preload" as="image"[^>]*fetchpriority="high"/, 'product page must preload the first gallery image');
}

// INCIDENT-16072: thumbnails are display:none on mobile; lazy images there are never fetched.
{
  const product = fs.readFileSync(path.join(root, 'templates/product.jinja'), 'utf8');
  assert.match(product, /<img [^>]*src="\{\{ image\.image\.medium \}\}"[^>]*loading="lazy"/, 'server thumbnail img must be lazy');
  assert.match(product, /thumbImage\.loading = 'lazy';[\s\S]*thumbImage\.src = /, 'rebuilt thumbnail must be lazy before src is set');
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

// rkiza.com PageSpeed: ekko-lightbox.css only styles the fullscreen modal opened on click, so it must not block the product page's first paint.
{
  const product = fs.readFileSync(path.join(root, 'templates/product.jinja'), 'utf8');
  const tags = product.match(/<link\b[^>]*ekko-lightbox\.css[^>]*>/g) || [];
  assert.ok(tags.length, 'ekko-lightbox.css must still load, deferred');
  for (const tag of tags) assert.match(tag, /media="print" onload="this\.media='all'"/, tag);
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
  vm.runInNewContext(body + '; cartProductsHtmlChanged("", { products_count: 3, cart_items_quantity: 3, products: [] });', ctx);
  assert.equal(badgeCalls.length, 2, 'nonempty cart must refresh the header badge');
  assert.equal(badgeCalls[1].cart_items_quantity, 3);
}

// Store 161753: a srcset width descriptor must equal its image's real width, or phones download a file twice too wide.
{
  const slider = fs.readFileSync(path.join(root, 'sections/main-slider.jinja'), 'utf8');
  const pairs = [...slider.matchAll(/image_url\(slide\.image, w=(\d+)[^}]*\}\}\s*(\d+)w/g)];
  assert.ok(pairs.length >= 5, 'main slider still offers a srcset');
  for (const [, real, said] of pairs) assert.equal(said, real, `w=${real} is labelled ${said}w`);
  assert.equal(pairs.filter(([, w]) => w === '750').length, 2, 'a 412px phone at DPR 1.75 needs a ~721w candidate, not 960w');
  assert.match(slider, /\{% set above_fold = settings\.order is not defined or settings\.order <= 2 %\}/, 'only the first sections are above the fold');
  assert.match(slider, /\{% if key == 0 %\}\s*\{% if above_fold %\}fetchpriority="high"\{% else %\}loading="lazy"\{% endif %\}/, 'below-fold sliders must not compete with the first banner');
}

// Soft header a11y (Slack D0CRK2N3SCR 1796939324): icon-only header controls need a name, and no positive tabindex.
{
  const header = fs.readFileSync(path.join(root, 'components/header-search-header.jinja'), 'utf8');
  assert.doesNotMatch(header, /tabindex="[1-9]/, 'a positive tabindex breaks the keyboard order');
  for (const tag of header.match(/<(?:button|a)\b[^>]*>/g) || []) {
    if (/goBack|openSlidingMenu|a-shopping-cart|href="\/cart" (?:aria-label|style)/.test(tag)) assert.match(tag, /aria-label="\{\{ _\(/, `needs a translated aria-label: ${tag}`);
  }
}

{
  // Soft a11y follow-up (Slack D0CRK2N3SCR 1796939324): slide-menu back links, home link names, main landmark.
  const read = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };

  check(/(\w+)=document\.createElement\("button"\);\1\.type="button",\1\.innerHTML=e\+n\+i/.test(read('assets/slide-menu.ie.js')),
    'assets/slide-menu.ie.js: slide-menu back link must be a <button type="button">, not an <a> with no href');

  const layout = read('layout.jinja');
  check(/<main class="main flex-grow-1 app-content"/.test(layout) && (layout.match(/<main\b/g) || []).length === 1 && (layout.match(/<\/main>/g) || []).length === 1,
    'layout.jinja: page content must sit in exactly one <main> landmark');

  let depth = 0, nested = false;
  for (const t of read('components/product-card.jinja').match(/<a\b|<\/a>/g)) { depth += t === '</a>' ? -1 : 1; nested ||= depth > 1; }
  check(!nested, 'components/product-card.jinja: a link is nested inside the card link (browser splits it into empty links)');

  check(/<a href="[^"]*"\{% if not \(slide\.title or slide\.des or \(slide\.display_button and slide\.button_text\)\) %\} aria-label="\{\{ store\.name \}\}"\{% endif %\}/.test(read('sections/main-slider.jinja')),
    'sections/main-slider.jinja: a slide link with no title, text or button needs the store name as its label (and only then)');
  // INQUIRY-1169: the merchant names each gallery link; the store name is only the fallback.
  check(/<a href="\{\{ galler\.url \}\}" aria-label="\{\{ \(galler\.title or store\.name\) \| e \}\}"/.test(read('sections/ggallery.jinja')),
    'sections/ggallery.jinja: a gallery link is named by its escaped item title, else the store name (autoescape is off, so a quote in the title must not end the attribute)');
  check(JSON.parse(read('sections/ggallery.schema.json')).settings.find((s) => s.id === 'gallery').settings.some((s) => s.id === 'title' && s.type === 'text'),
    'sections/ggallery.schema.json: each gallery item needs an optional text title');
  check(/<a href="\{\{ card\.url \}\}"\{% if not card\.title %\} aria-label="\{\{ store\.name \}\}"\{% endif %\}>/.test(read('sections/cards-slider-section.jinja')),
    'sections/cards-slider-section.jinja: a card link with no title needs the store name as its label (and only then)');

  for (const f of ['components/product-card.jinja', 'components/footer-store-section.jinja', 'sections/ggallery.jinja', 'sections/main-slider.jinja', 'sections/cards-slider-section.jinja']) {
    for (const [, open, , inner] of Array.from(read(f).matchAll(/(<(a|button)\b[^>]*>)([\s\S]*?)<\/\2>/g))) {
      const text = inner.replace(/\{#[\s\S]*?#\}/g, '').replace(/<img\b[^>]*\balt="[^"]+"[^>]*>/g, 'IMG').replace(/<[^>]+>|\{%[\s\S]*?%\}/g, '').trim();
      if (!text) check(/aria-label="/.test(open), `${f}: needs an aria-label: ${open.replace(/\s+/g, ' ').slice(0, 140)}`);
    }
  }
  assert.deepEqual(fails, [], `soft a11y follow-up:\n- ${fails.join('\n- ')}`);
}

// REQUEST-248: the merchant can hide the product options table; a store that never saved the setting keeps it.
{
  const product = fs.readFileSync(path.join(root, 'templates/product.jinja'), 'utf8');
  assert.match(product, /\{% if product\.has_variants and settings\.product_page_show_options_table != false %\}\s*<section class="product-selection/, 'options table must be guarded by product_page_show_options_table');
  const group = JSON.parse(fs.readFileSync(path.join(root, 'layout.schema.json'), 'utf8')).groups.find((g) => g.id === 'product_page');
  const setting = group?.settings.find((s) => s.id === 'show_options_table');
  assert.deepEqual(setting && [setting.type, setting.default], ['checkbox', true], 'layout.schema.json needs product_page.show_options_table checkbox, default true');
}

console.log('security regressions: ok');
