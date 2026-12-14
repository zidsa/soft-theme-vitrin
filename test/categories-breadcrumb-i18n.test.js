const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const tpl = fs.readFileSync(path.join(root, 'templates/categories.jinja'), 'utf8');
const po = fs.readFileSync(path.join(root, 'locale/ar/LC_MESSAGES/messages.po'), 'utf8');

const crumb = tpl.match(/<li class="breadcrumb-item active[^>]*>([\s\S]*?)<\/li>/);
assert(crumb, 'categories page has an active breadcrumb item');
const m = crumb[1].match(/^\s*\{\{\s*_\(\s*["']([^"']+)["']\s*\)\s*\}\}\s*$/);
assert(m, `breadcrumb label is translated, got: ${crumb[1].trim()}`);
assert(po.includes(`msgid "${m[1]}"\nmsgstr "جميع التصنيفات"`), `expected Arabic categories label for ${m[1]}`);
console.log('ok categories breadcrumb is translated');