// Only the visible gallery photo loads eagerly; hidden slides wait (storefront_squad 1798545700.321289).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = fs.readFileSync(path.join(__dirname, '..', 'templates', 'product.jinja'), 'utf8');

const tag = src.match(/<img [^\n]*class="carousel-img"[^\n]*>/)[0];
const render = (first) => tag.replace(/{%\s*if loop\.first\s*%}(.*?)(?:{%\s*else\s*%}(.*?))?{%\s*endif\s*%}/, (_, a, b) => (first ? a : b || ''));
assert.match(render(true), /src="{{ image\.image\.large }}" fetchpriority="high"/);
assert.doesNotMatch(render(true), /data-lazy/);
assert.match(render(false), /data-lazy="{{ image\.image\.large }}"/);
assert.doesNotMatch(render(false), /\ssrc=|fetchpriority/);

const fn = (name) => {
  const start = src.indexOf(`function ${name}`);
  let depth = 0;
  let end = src.indexOf('{', start);
  do {
    if (src[end] === '{') depth++;
    if (src[end] === '}') depth--;
    end++;
  } while (depth);
  return src.slice(start, end);
};

const imgs = [];
const el = () => ({
  style: {}, dataset: {}, children: [],
  appendChild(c) { this.children.push(c); }, append() {}, replaceChildren() {}, addEventListener() {}, setAttribute() {},
});
const document = {
  createElement: (t) => { const e = el(); if (t === 'img') imgs.push(e); return e; },
  getElementById: el, querySelector: el,
};
const $ = () => ({ removeClass() { return this; }, addClass() { return this; }, remove() {}, hasClass: () => false });
const ctx = { document, $, $slick: null, getSafeNavigationUrl: (u) => u, requestAnimationFrame() {}, productMediaPlayIconUrl: '' };
vm.runInNewContext(`${fn('updateProductImages')}; updateProductImages(v)`, Object.assign(ctx, {
  v: { name: 'p', media: [1, 2, 3].map((n) => ({ image: { large: `L${n}`, medium: `M${n}` } })) },
}));
const slides = imgs.filter((i) => i.className === 'carousel-img');
assert.deepStrictEqual(slides.map((i) => i.src), ['L1', undefined, undefined]);
assert.deepStrictEqual(slides.map((i) => i.dataset.lazy), [undefined, 'L2', 'L3']);

let opts;
const $slick = () => ({ hasClass: () => false, slick: (o) => { opts = o; } });
vm.runInNewContext(`var initSlickTimer = null; ${fn('initSlick')}; initSlick([1, 2])`, { $slick, window: {}, setTimeout, clearTimeout });
assert.strictEqual(opts.lazyLoad, 'anticipated');

console.log('ok product gallery loads only the first photo eagerly');
