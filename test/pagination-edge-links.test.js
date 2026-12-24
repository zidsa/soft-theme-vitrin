const assert = require('assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'components/pagination.jinja'), 'utf8');
const anchorAfter = (label) => {
  const i = src.indexOf(label);
  return src.slice(src.lastIndexOf('<a', i), i);
};
for (const label of ['_("Prev")', '_("Next")']) {
  assert.match(anchorAfter(label), /{%\s*if[^%]*%}\s*href=/, `${label} link must render href only when that page exists`);
}
console.log('ok pagination edge links have no href past the first or last page');
