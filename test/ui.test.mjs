import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalog, createProject } from '#catalog';
import { parseFile } from '#model';
import { bytes, useBrowser } from '../scripts/browser.mjs';
import { root } from '../scripts/build.mjs';

const dir = resolve(root, 'test-results');
const pageFile = resolve(root, 'dist/index.html');
const pngSize = (data) => [data.readUInt32BE(16), data.readUInt32BE(20)];
async function uiTest(suite) {
  await useBrowser(pageFile, async (page, browser) => {
    try {
      await suite(page, browser);
    } catch (err) {
      if (err.message.includes('data:text/javascript;base64')) throw Error(err.message.split('\n')[0]);
      throw err;
    }
  });
}
mkdirSync(dir, { recursive: true });
test('六份试卷 · 两个阶段 · 独立 SVG 和 PNG、题面 PNG、字号边界', () =>
  uiTest(async (page, browser) => {
    console.log('Chromium', browser.version());
    for (const type of Object.keys(catalog)) {
      const q = createProject(type);
      for (const stage of ['base', 'explain']) {
        q.stage = stage;
        const title = type + '/' + stage;
        const text = (await bytes(page, q, 'svg')).toString();
        assert.doesNotMatch(
          text,
          /data-(?:layer|tag)|<script|foreignObject|href=|NaN|Infinity|<metadata/,
        );
        assert.equal(text.includes('>G</text>'), type === 'chord' && stage === 'explain');
        if (type === 'paper' && stage === 'base')
          assert.doesNotMatch(text, /<path|<circle|<polyline points="[\d., -]{60}/);
        if (type === 'ellipse') assert.match(text, /<ellipse /);
        if (type === 'motion') assert.match(text, /103,416 228,84 353,84 603,416/);
        if (type === 'circuit') assert.match(text, /360,222 360,97 459,97/);
        if (type === 'chord') assert.match(text, /474.6,97.2 169,250 474.6,402.8/);
        if (type === 'functions') assert.match(text, /cx="382.75" cy="289.5"/);
        const png = await bytes(page, q, 'png');
        assert.deepEqual(pngSize(png), [1440, 1000], title);
        const full = await bytes(page, q, 'sheet');
        assert.equal(pngSize(full)[0], 1600, title);
        assert.ok(full.length > 20000, title);
        for (const font of [16, 30]) {
          const changed = structuredClone(q);
          changed.style.font = font;
          changed.style.weight = 4;
          try {
            await bytes(page, changed, 'svg');
          } catch (err) {
            throw Error(title + ' ' + font + ' ' + err.message.split('\n')[0]);
          }
        }
      }
    }
  }));
test('实际操作 · 题图切换、手动标注、撤销重做、图稿文件和导出', () =>
  uiTest(async (page) => {
    const $ = (s) => page.locator(s);
    const active = () => page.evaluate(() => diagramTool.project());
    assert(await page.evaluate(() => diagramTool.valid()));
    await page.screenshot({ path: resolve(dir, 'editor.png') });
    await $('#explain').click();
    assert.equal(await $('[data-tag="F"]').count(), 1);
    await $('#base').click();
    assert.equal(await $('[data-tag="F"]').count(), 0);
    const label = await $('[data-tag="A"]').boundingBox();
    await page.mouse.move(label.x + label.width / 2, label.y + label.height / 2);
    await page.mouse.down();
    await page.mouse.move(label.x - 20, label.y + label.height / 2, { steps: 4 });
    await page.mouse.up();
    assert.ok((await active()).offsets.A);
    await $('#undo').click();
    assert.deepEqual((await active()).offsets, {});
    await $('#redo').click();
    assert.ok((await active()).offsets.A);
    await $('#recover').click();
    assert.deepEqual((await active()).offsets, {});
    await $('#p-radius').fill('');
    assert(await $('#export').isDisabled());
    assert(await $('#warning').isVisible());
    await $('#undo').click();
    assert(await $('#export').isEnabled());
    await $('[data-color="teal"]').click();
    const saved = page.waitForEvent('download');
    await $('#save').click();
    const file = await (await saved).path(),
      data = parseFile(readFileSync(file, 'utf8'));
    assert.equal(data.style.theme, 'teal');
    await $('#reset').click();
    await $('#file').setInputFiles(file);
    await page.waitForFunction(() => diagramTool.project().style.theme === 'teal');
    await $('[data-tab="json"]').click();
    await $('#json').fill('{');
    assert(await $('#export').isDisabled());
    await $('#apply').click();
    assert(await $('#toast').isVisible());
    await $('#discard').click();
    assert(await $('#export').isEnabled());
    await $('#export').click();
    await $('input[value="svg"]').check({ force: true });
    const svg = page.waitForEvent('download');
    await $('#download').click();
    assert.match(readFileSync(await (await svg).path(), 'utf8'), /<svg .*viewBox="0 0 720 500"/);
    await $('#export').click();
    await $('#transparent').check();
    await $('#density').selectOption('3');
    const dl = page.waitForEvent('download');
    await $('#download').click();
    assert.deepEqual(pngSize(readFileSync(await (await dl).path())), [2160, 1500]);
  }));
test('浙江选考试卷原文节选与选项排版，下载题面', () =>
  uiTest(async (page) => {
    await page.locator('[data-diagram="motion"]').click();
    await page.locator('[data-tab="body"]').click();
    // 2018 浙江物理下半年第 4 题。仅用原文后半句及选项，单位转为数学排版。
    await page.locator('#stem').fill('在 $t=0$ 到 $t=40\\,\\mathrm{s}$ 这段时间内，汽车的位移是');
    await page
      .locator('#choices')
      .fill('$0$\n$30\\,\\mathrm{m}$\n$750\\,\\mathrm{m}$\n$1200\\,\\mathrm{m}$');
    assert.equal(await page.locator('#art .opt').count(), 4);
    assert.ok((await page.locator('#art .katex').count()) >= 6);
    await page.locator('#export').click();
    assert(await page.locator('input[value=sheet]').isChecked());
    const dl = page.waitForEvent('download');
    await page.locator('#download').click();
    const file = await dl;
    await file.saveAs(resolve(dir, 'zhejiang-2018-excerpt.png'));
    const png = readFileSync(await file.path());
    assert.equal(pngSize(png)[0], 1600);
    assert(pngSize(png)[1] > 1250);
  }));
test('桌面、平板和窄屏布局，六个实际图型可切换', () =>
  uiTest(async (p) => {
    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 844 });
      for (const type of Object.keys(catalog)) {
        await p.locator('[data-diagram="' + type + '"]').click();
        await p.locator('#fit').click();
        const state = await p.evaluate(() => ({
          key: diagramTool.project().type,
          valid: diagramTool.valid(),
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          squeezed: [...document.querySelectorAll('#library button')].some(
            (el) => el.scrollWidth > el.clientWidth + 2,
          ),
          fit:
            document.querySelector('#page').offsetWidth <=
            document.querySelector('#viewport').clientWidth,
        }));
        assert.deepEqual(
          state,
          { key: type, valid: true, overflow: false, squeezed: false, fit: true },
          width + ' ' + type,
        );
      }
      if (width === 390) await p.screenshot({ path: resolve(dir, 'mobile.png'), fullPage: true });
    }
  }));
