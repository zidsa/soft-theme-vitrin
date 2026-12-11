// Keyboard focus in the mobile slide menu (Slack D0CQVB34JCE 1797011083, tawredex.com [3118987]).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const bundle = fs.readFileSync(path.join(__dirname, '..', 'assets', 'slide-menu.ie.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'assets', 'slide-menu.css'), 'utf8');
const html = `<!doctype html><html dir="rtl"><head><style>${css}</style></head><body>
<nav class="slide-menu" id="sliding-menu"><ul>
  <li><a href="/c/1" id="t1">صلصات وتوابل</a><ul>
    <li><a href="/c/11" id="t11">البهارات</a><ul><li><a href="/c/111">فلفل</a></li></ul></li>
    <li><a href="/c/12">مخللات</a></li>
  </ul></li>
  <li><a href="/c/2" id="t2">منتجات آسيوية</a><ul><li><a href="/c/21">صويا</a></li></ul></li>
</ul></nav>
<script>${bundle}</script>
<script>window.slidingMenu = new SlideMenu(document.getElementById('sliding-menu'), { position: 'right', showBackLink: true, backLinkBefore: '<span class="icon-arrow_right"></span>', submenuLinkAfter: '<span class="icon-arrow_left"></span>' });</script>
</body></html>`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent(html);
  const settle = () => page.waitForFunction(() => !window.slidingMenu.isAnimating, null, { timeout: 2000 });
  const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.className || document.activeElement.tagName);
  const visibleBack = () => page.evaluate(() => {
    const b = document.activeElement;
    return b.matches('.slide-menu__backlink') && b.offsetParent !== null;
  });

  await page.evaluate(() => window.slidingMenu.open(false));

  for (const [trigger, level] of [['t1', 1], ['t11', 2], ['t2', 1]]) {
    await page.focus(`#${trigger}`);
    await page.keyboard.press('Enter');
    await settle();
    assert.equal(await page.evaluate(() => window.slidingMenu.level), level, `${trigger} opens level ${level}`);
    assert.ok(await visibleBack(), `opening ${trigger} moves focus to its visible back button (now: ${await active()})`);
    if (trigger === 't11') {
      await page.keyboard.press('Space');
      await settle();
      assert.equal(await active(), 't11', 'back from level 2 returns focus to البهارات');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Space');
      await settle();
      assert.equal(await active(), 't1', 'back from level 1 returns focus to صلصات وتوابل');
      continue;
    }
    if (trigger === 't1') continue;
    await page.keyboard.press('Space');
    await settle();
    assert.equal(await active(), 't2', 'back returns focus to منتجات آسيوية');
  }

  await page.focus('#t2');
  await page.keyboard.press('Enter');
  await settle();
  await page.evaluate(() => window.slidingMenu.close(false));
  await page.evaluate(() => window.slidingMenu.open(false));
  assert.equal(await page.evaluate(() => window.slidingMenu.level), 1, 'reopening keeps the submenu level');
  await page.focus('#t2 + ul .slide-menu__backlink');
  await page.keyboard.press('Space');
  await settle();
  assert.equal(await active(), 't2', 'back after close and reopen returns focus to منتجات آسيوية');

  await browser.close();
  console.log('slide-menu focus: ok');
})().catch((e) => { console.error(e.message); process.exit(1); });
