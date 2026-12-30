import { parseArgs } from 'node:util';
import { readFileSync, mkdirSync, existsSync, writeFileSync, statSync } from 'node:fs';
import { basename, extname, resolve, join } from 'node:path';
import { catalog, createProject } from '#catalog';
import { parseFile } from '#model';
import { build } from './build.mjs';
import { useBrowser, bytes } from './browser.mjs';

const help = `
npm run render -- [--out out] [--formats svg,png,sheet,json] [--scale 2] [--transparent] 图稿.json ...
npm run render -- --papers [--stage base|explain] [--out out]
--papers 读取六道公开试卷的制图条件，不生成变式
--stage 指定图层，省略时沿用输入图稿
--force 允许覆盖已有成品，不覆盖输入文件
`;

async function render() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string', default: 'out' },
      formats: { type: 'string', default: 'svg,png,sheet,json' },
      scale: { type: 'string', default: '2' },
      transparent: { type: 'boolean' },
      stage: { type: 'string' },
      papers: { type: 'boolean' },
      force: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help || (!values.papers && !positionals.length)) {
    console.log(help);
    return;
  }
  if (values.papers && positionals.length) throw Error('请分别处理试卷条件和自有图稿');
  const formats = [...new Set(values.formats.split(','))];
  if (formats.some((f) => !['svg', 'png', 'sheet', 'json'].includes(f))) throw Error('无效的输出格式');
  if (!['1', '2', '3'].includes(values.scale)) throw Error('倍率只支持 1、2、3');
  if (values.stage !== undefined && !['base', 'explain'].includes(values.stage))
    throw Error('图层应为 base 或 explain');
  const dir = resolve(values.out);
  const inputs = positionals.map((s) => resolve(s));
  const jobs = values.papers
    ? Object.keys(catalog).map((key) => [key, createProject(key)])
    : inputs.map((file) => {
        if (statSync(file).size > 100000) throw Error('图稿超过 100 KB');
        return [basename(file, extname(file)), parseFile(readFileSync(file, 'utf8'))];
      });
  const used = new Set(inputs.map((s) => s.toLowerCase())),
    batch = [];
  for (const [key, project] of jobs) {
    if (values.stage) project.stage = values.stage;
    const files = [];
    for (const format of formats) {
      const file = join(
        dir,
        key +
          (project.stage === 'explain' ? '.explain' : '') +
          (format === 'sheet' ? '.sheet.png' : '.' + format),
      );
      if (used.has(file.toLowerCase())) throw Error('文件名冲突，请分目录导出 ' + file);
      if (existsSync(file) && !values.force) throw Error('文件已存在，请换目录或指定 --force ' + file);
      used.add(file.toLowerCase());
      files.push({ file, format });
    }
    batch.push({ key, project, files });
  }
  mkdirSync(dir, { recursive: true });
  await useBrowser(build(), async (page) => {
    for (const { key, project, files } of batch) {
      try {
        const data = [];
        for (const item of files)
          data.push(await bytes(page, project, item.format, +values.scale, values.transparent));
        files.forEach(({ file }, i) => writeFileSync(file, data[i], { flag: values.force ? 'w' : 'wx' }));
        console.log(key, project.stage, files.length + ' 个文件');
      } catch (e) {
        throw Error(key + ' 导出失败 ' + e.message.split('\n')[0]);
      }
    }
  });
  console.log('输出目录', dir);
}
render().catch((e) => {
  console.error(e.message.split('\n')[0]);
  process.exitCode = 1;
});
