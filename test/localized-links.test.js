const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const files = [
  'components/product-card.jinja',
  'sections/category-products-section.jinja',
  'sections/category-section.jinja',
  'templates/category.jinja',
];
const hardcoded = [];
for (const f of files) {
  fs.readFileSync(path.join(root, f), 'utf8').split('\n').forEach((line, i) => {
    if (/href="\/(products|categories)\//.test(line)) hardcoded.push(`${f}:${i + 1}`);
  });
}
assert.deepStrictEqual(hardcoded, [], `product and category links must keep the /en/ prefix (url_for or localized_url), hardcoded at: ${hardcoded.join(', ')}`);
console.log('ok product and category links are localized');
