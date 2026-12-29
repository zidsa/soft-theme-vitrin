const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// jQuery is a classic script at the end of body, so a slider's inline script must not touch $ before window load.
for (const file of ['components/blogs/blogs-slider.jinja', 'components/product-slider.jinja']) {
  const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const script = src
    .match(/<script>([\s\S]*?)<\/script>/)[1]
    .replace(/{{\s*carousel_id\s*\|\s*tojson\s*}}/g, '"c1"')
    .replace(/{{[^}]*}}/g, '1');

  let onLoad;
  let slickCalled = false;
  const window = { addEventListener: (type, fn) => { if (type === 'load') onLoad = fn; } };
  const context = { window, document: { getElementById: (id) => ({ id }) } };

  assert.doesNotThrow(() => vm.runInNewContext(script, context), `${file} uses $ before jQuery loads`);
  assert.ok(onLoad, `${file} registers a load listener`);

  const $slider = { length: 1, hasClass: () => false, removeClass: () => {}, on: () => $slider, slick: () => { slickCalled = true; return $slider; } };
  context.$ = window.$ = window.jQuery = () => $slider;
  onLoad();
  assert.ok(slickCalled, `${file} initializes slick on load`);
}

console.log('ok blog and product sliders wait for window load before using jQuery');
