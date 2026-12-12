const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const header = fs.readFileSync(path.join(root, 'components/header-search-header.jinja'), 'utf8');
const page = fs.readFileSync(path.join(root, 'header.jinja'), 'utf8');
const main = fs.readFileSync(path.join(root, 'assets/main.js'), 'utf8');

const toggle = header.match(/<(\w+)[^>]*class="[^"]*\bsm-search-icon\b[^"]*"[^>]*>/);
assert.ok(toggle, 'mobile search toggle exists');
assert.equal(toggle[1], 'button', 'mobile search toggle is a real <button> (Tab and Enter/Space reach it)');
assert.match(toggle[0], /type="button"/, 'toggle never submits a form');
assert.match(toggle[0], /aria-label="\{\{\s*_\('Search'\)\s*\}\}"/, 'toggle has a translated accessible name');
assert.match(toggle[0], /aria-expanded="false"/, 'toggle exposes its closed state');
assert.match(toggle[0], /aria-controls="sm-search-div"/, 'toggle names the panel it controls');
assert.match(header, /<span[^>]*aria-hidden="true"/, 'the icon glyph is hidden from the accessible name');
assert.match(page, /class="sm-search-div" id="sm-search-div"/, 'the controlled panel carries the id');

const onToggle = main.slice(main.indexOf("$('.sm-search-icon')"), main.indexOf("$(document).on('keydown'"));
assert.match(onToggle, /toggleClass\('show'\)/, 'clicking the toggle opens and closes the panel');
assert.match(onToggle, /attr\('aria-expanded', open\)/, 'the click handler sets aria-expanded to the open state');
assert.match(onToggle, /if \(open\)[^;]*search-input-input[^;]*focus/, 'only opening the search moves focus into the input');

const escapeAt = main.indexOf("e.key === 'Escape'");
const onEscape = main.slice(escapeAt, escapeAt + 300);
assert.match(onEscape, /removeClass\('show'\)/, 'Escape closes the mobile search');
assert.match(onEscape.slice(0, onEscape.indexOf("removeClass('show')")), /hasClass\('show'\)/, 'Escape closes the search only while it is open');
assert.match(onEscape, /attr\('aria-expanded', false\)/, 'Escape clears the expanded state');
assert.match(onEscape, /sm-search-icon[\s\S]{0,80}trigger\('focus'\)/, 'Escape returns focus to the toggle');

// Enter on the toggle moves focus into the input; a keyup search handler would then fire an empty search.
assert.match(main, /\.search-input-input'\)\.on\('keydown'/, 'the search input submits on Enter');
assert.doesNotMatch(main, /\.search-input-input'\)\.on\('keyup'/, 'search submits on keydown, not keyup');

console.log('mobile search a11y: ok');
