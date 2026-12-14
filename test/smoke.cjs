// Run `npm run test:browser` after installing Chromium for Playwright.
// Set SMOKE_URL for a preview build, or CHROMIUM_PATH for a system browser.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function snapshot(page, label) {
  if (process.env.SMOKE_SHOTS === '1') {
    await page.screenshot({ path: 'test-results/' + label + '.png', timeout: 45000 });
  }
}

const selected = ':is([aria-pressed="true"], [aria-current="true"], [aria-current="step"])';

async function inspect(browser, url, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1050, height: 665 };
  const page = await browser.newPage({
    viewport, isMobile: mobile, hasTouch: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && !m.location().url?.endsWith('/favicon.ico')) errors.push(m.text());
  });
  page.setDefaultTimeout(45000);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const canvas = page.locator('#scene canvas').first();
    await canvas.waitFor({ state: 'visible' });
    const info = await canvas.evaluate(c => ({
      width: c.width, height: c.height,
      webgl2: !!c.getContext('webgl2') && !c.getContext('webgl2').isContextLost(),
    }));
    assert.ok(info.width > 100 && info.height > 100 && info.webgl2, JSON.stringify(info));
    await page.locator('#scene-status').waitFor({ state: 'hidden' });
    await page.locator('[data-view="0"]' + selected).waitFor();
    assert.equal(await page.locator('[data-time]' + selected).count(), 1);
    // Settle background motion before comparing frames so moving birds cannot
    // be mistaken for a successful camera drag on a slow software renderer.
    if (!mobile) await page.emulateMedia({ reducedMotion: 'reduce' });
    await snapshot(page, mobile ? 'mobile' : 'desktop');
    const geometry = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const clipped = [...document.querySelectorAll(
        'button[data-view],button[data-time],#about,#tour,#reset'
      )].filter(b => {
        const r = b.getBoundingClientRect();
        return !r.width || !r.height || r.left < -1 || r.top < -1 ||
          r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
      }).map(b => b.outerHTML);
      return { overflow, clipped };
    });
    assert.ok(geometry.overflow <= 1, 'horizontal overflow: ' + geometry.overflow);
    assert.deepEqual(geometry.clipped, [], 'clipped controls: ' + geometry.clipped.join('\n'));
    const home = await page.locator('#view-name').innerText();
    assert.ok(home.trim());
    const use = async selector => {
      const el = page.locator(selector);
      if (mobile) await el.tap(); else await el.click();
    };
    const clip = { x: Math.round(viewport.width * .35), y: Math.round(viewport.height * .34),
      width: Math.round(viewport.width * .30), height: Math.round(viewport.height * .25) };
    const frame = () => page.screenshot({ clip, timeout: 45000 });
    const before = await frame();
    assert.ok(before.length > 1000, 'The scene appears empty');
    if (mobile) {
      assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: viewport.height / 2 }],
      });
      await touch('touchStart', 160);
      await touch('touchMove', 190);
      await touch('touchMove', 224);
      await touch('touchEnd');
      await cdp.detach();
    } else {
      await page.mouse.move(640, 365);
      await page.mouse.down();
      await page.mouse.move(754, 391, { steps: 4 });
      await page.mouse.up();
      await page.mouse.wheel(0, -130);
    }
    await page.waitForTimeout(450);
    assert.ok(!(await frame()).equals(before), 'Pointer input left the scene unchanged');
    await snapshot(page, mobile ? 'touch' : 'orbit');
    if (!mobile) {
      await page.locator('[data-view="1"]').focus();
      await page.keyboard.press('Enter');
      await page.locator('[data-view="1"]' + selected).waitFor();
      await page.keyboard.press('4');
      await page.locator('[data-view="3"]' + selected).waitFor();
      await page.keyboard.press('r');
      await page.locator('[data-view="0"]' + selected).waitFor();
    }
    for (const i of [2, 3, 1]) {
      await use('[data-view="' + i + '"]');
      await page.locator('[data-view="' + i + '"]' + selected).waitFor();
      assert.equal(await page.locator('[data-view]' + selected).count(), 1);
    }
    assert.notEqual(await page.locator('#view-name').innerText(), home);
    for (const theme of ['day', 'dusk', 'dawn']) {
      await use('[data-time="' + theme + '"]');
      await page.locator('[data-time="' + theme + '"]' + selected).waitFor();
      assert.equal(await page.locator('[data-time]' + selected).count(), 1);
      if (theme === 'dusk' && process.env.SMOKE_SHOTS === '1') {
        await page.waitForTimeout(2300);
        await snapshot(page, mobile ? 'mobile-dusk' : 'desktop-dusk');
      }
    }
    await use('#reset');
    await page.locator('[data-view="0"]' + selected).waitFor();
    assert.equal(await page.locator('#view-name').innerText(), home);
    await use('#tour');
    await page.locator('#tour[aria-pressed="true"]').waitFor();
    if (mobile) {
      // Reduced motion snaps rather than interpolating, but the user can still
      // opt in to an automatic tour. Check that it actually visits another view.
      await page.locator('[data-view="1"]' + selected).waitFor();
    }
    await use('#tour');
    await page.locator('#tour[aria-pressed="false"]').waitFor();
    await use('#about');
    const dialog = page.locator('#about-dialog');
    await dialog.waitFor({ state: 'visible' });
    if (mobile) await use('#about-dialog .dialog-close');
    else await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(mobile ? 'Mobile / touch / reduced motion: OK' : 'Desktop / pointer / keyboard: OK', info);
  } catch (error) {
    if (errors.length) console.error(errors);
    throw error;
  } finally {
    await page.close();
  }
}

async function inspectFallback(browser, url) {
  const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      return kind.includes('webgl') ? null : get.call(this, kind, ...args);
    };
  });
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('#tour:disabled').waitFor();
    assert.ok(await page.locator('#scene-status').isVisible());
    const home = await page.locator('#view-name').innerText();
    await page.locator('[data-view="3"]').click();
    assert.notEqual(await page.locator('#view-name').innerText(), home);
    assert.deepEqual(errors, []);
    console.log('WebGL unavailable / reading mode: OK');
  } finally {
    await page.close();
  }
}

async function smoke() {
  let server;
  let browser;
  try {
    let url = process.env.SMOKE_URL;
    if (!url) {
      const { createServer } = await import('vite');
      server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
      await server.listen();
      url = server.resolvedUrls.local[0];
    }
    const executablePath = process.env.CHROMIUM_PATH || undefined;
    browser = await chromium.launch({
      headless: true, executablePath,
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    });
    await inspect(browser, url, false);
    await inspect(browser, url, true);
    await inspectFallback(browser, url);
  } finally {
    await browser?.close();
    await server?.close();
  }
}

smoke().catch(error => { console.error(error); process.exitCode = 1; });
