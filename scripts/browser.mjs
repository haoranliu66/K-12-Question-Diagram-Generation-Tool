import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

export function executable() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const folder = join(homedir(), 'AppData', 'Local', 'ms-playwright');
  const cached = existsSync(folder)
    ? readdirSync(folder)
        .sort()
        .reverse()
        .map((d) => join(folder, d, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'))
    : [];
  const candidates = [
    chromium.executablePath(),
    ...cached,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ];
  const found = candidates.find((s) => existsSync(s));
  if (!found) throw Error('找不到浏览器，请设置 CHROME_PATH 或安装 Playwright Chromium');
  return found;
}

export async function useBrowser(html, run) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: executable(),
    timeout: 20000,
    args: ['--disable-logging'],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 915 },
      locale: 'zh-CN',
      offline: true,
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 240)));
    await page.goto(pathToFileURL(html).href);
    if (!(await page.evaluate(() => !!window.diagramTool)))
      throw Error('编辑器未加载 ' + errors.join('\n'));
    await run(page, browser);
    if (errors.length) throw Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
}
export async function bytes(page, q, format, scale = 2, transparent = false) {
  const url = await page.evaluate(
    async ({ q, format, scale, transparent }) => {
      const data = await window.diagramTool.artifact(q, format, scale, transparent);
      return new Promise((ok, fail) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result);
        reader.onerror = () => fail(reader.error);
        reader.readAsDataURL(data);
      });
    },
    { q, format, scale, transparent },
  );
  return Buffer.from(url.split(',')[1], 'base64');
}
