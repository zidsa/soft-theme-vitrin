const assert = require('assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'components/pagination.jinja'), 'utf8');

// Renders only the Prev/Next anchor; its conditions and page expressions are also valid JS, so anything else throws.
const renderLink = (label, currentPage, totalPages) => {
  const i = src.indexOf(label);
  const anchor = src.slice(src.lastIndexOf('<a', i), i);
  const [, cond, then, otherwise] = anchor.match(/{%\s*if\s+(.+?)\s*%}(.*?){%\s*else\s*%}(.*?){%\s*endif\s*%}/s);
  const evaluate = (expr) => new Function('currentPage', 'totalPages', `return (${expr});`)(currentPage, totalPages);
  return (evaluate(cond) ? then : otherwise).replace(
    /{{\s*session\.url\.include_query_params\(page=(.+?)\)\s*}}/g,
    (_, expr) => `?page=${evaluate(expr)}`,
  );
};
const href = (html) => (html.match(/href="([^"]*)"/) || [])[1];
const disabled = (html) => /aria-disabled="true"/.test(html) && /tabindex="-1"/.test(html);
const prev = (page, total) => renderLink('_("Prev")', page, total);
const next = (page, total) => renderLink('_("Next")', page, total);

assert.equal(href(prev(1, 4)), undefined, 'Prev has no href on the first page');
assert.ok(disabled(prev(1, 4)), 'Prev is aria-disabled on the first page');
assert.equal(href(next(1, 4)), '?page=2', 'Next points at page 2 from page 1');

assert.equal(href(prev(2, 4)), '?page=1', 'Prev points at N-1 on a middle page');
assert.equal(href(next(2, 4)), '?page=3', 'Next points at N+1 on a middle page');

assert.equal(href(prev(4, 4)), '?page=3', 'Prev points at page 3 from the last page');
assert.equal(href(next(4, 4)), undefined, 'Next has no href on the last page');
assert.ok(disabled(next(4, 4)), 'Next is aria-disabled on the last page');

console.log('ok pagination edge links have no href past the first or last page');
